import type { ExerciseId, SetSummary } from '../events';

// Active-calorie estimate for a set, from the 2024 Compendium of Physical
// Activities (Herrmann et al., J Sport Health Sci 2024). Method and sources:
// docs/calories.md.
//
//   net kcal = (MET - 1) x body weight (kg) x active hours
//
// "Net" removes the resting 1 MET, because that energy would be burned anyway.
// The Compendium has no code for single bodyweight exercises, only group codes
// (calisthenics light 2.8 / moderate 3.8 / vigorous 7.5, bodyweight resistance
// 3.0 / 6.5, circuits, aerobic dance...). We pick the nearest group code and
// tier it by the user's measured rep rate. The mapping is our inference, so the
// result is always shown as a rounded range, never a precise number.

export const DEFAULT_WEIGHT_KG = 60; // neutral placeholder between the ICMR-NIN reference man (65) and woman (55)

type Tier = [light: number, moderate: number, vigorous: number];

interface Row {
  full: Tier;
  easy: Tier;
  /** reps per minute at or below which the effort is "light" / "moderate" (above = vigorous) */
  light: number;
  moderate: number;
}

// Values: 2024 Compendium codes 02056 (3.0), 02022 (3.8), 02057 (6.5), 02020 (7.5),
// 02035 (5.0), 02005 (4.8), 02024 (2.8). Easier variants have no code of their
// own, so they sit one step lower (our inference).
const TABLE: Record<ExerciseId, Row> = {
  squat: { full: [3.0, 3.8, 6.5], easy: [2.8, 3.0, 3.8], light: 8, moderate: 15 },
  pushup: { full: [3.0, 3.8, 7.5], easy: [2.8, 3.0, 3.8], light: 6, moderate: 12 },
  lunge: { full: [3.0, 3.8, 6.5], easy: [2.8, 3.0, 3.8], light: 8, moderate: 14 },
  jumping_jack: { full: [3.8, 5.0, 7.5], easy: [3.0, 4.8, 4.8], light: 30, moderate: 50 },
  plank: { full: [2.8, 2.8, 2.8], easy: [2.8, 2.8, 2.8], light: Infinity, moderate: Infinity },
};

// Cross-check: measured net cost per repetition, in kcal per kg of body weight
// (Nakagata et al. 2022, J Strength Cond Res: squat 0.50 and push-up 0.77 kcal
// per rep for 66 kg men at a slow 6 s tempo). Knee push-ups: half (our guess).
const PER_REP_KCAL_PER_KG: Partial<Record<ExerciseId, { full: number; easy: number | null }>> = {
  squat: { full: 0.0076, easy: null },
  pushup: { full: 0.0117, easy: 0.0058 },
};

export interface CalorieEstimate {
  /** Point estimate, net ("active") kcal. */
  kcal: number;
  low: number;
  high: number;
  /** The MET value used. */
  met: number;
  /** True when the two methods disagreed and the range was widened. */
  wide: boolean;
}

function tierIndex(row: Row, repsPerMin: number): 0 | 1 | 2 {
  if (repsPerMin <= row.light) return 0;
  if (repsPerMin <= row.moderate) return 1;
  return 2;
}

export function metFor(exercise: ExerciseId, easier: boolean, repsPerMin: number): number {
  const row = TABLE[exercise];
  return (easier ? row.easy : row.full)[tierIndex(row, repsPerMin)];
}

export function estimateSet(s: SetSummary, weightKg: number): CalorieEstimate {
  const empty: CalorieEstimate = { kcal: 0, low: 0, high: 0, met: 0, wide: false };
  if (!(s.reps > 0) || !(weightKg > 0)) return empty;
  const isHold = s.exercise === 'plank';
  // Active time: measured time in position; plank = seconds held. Never shorter
  // than a plausible minimum for the reps counted.
  const fallback = s.durationSec > 0 ? s.durationSec : s.reps * 3;
  const measured = isHold ? s.reps : (s.activeSec ?? fallback);
  const activeSec = isHold ? measured : Math.max(measured, s.reps * 0.8);
  const repsPerMin = isHold ? 0 : s.reps / (activeSec / 60);
  const met = metFor(s.exercise, s.easier, repsPerMin);
  let kcal = Math.max(0, met - 1) * weightKg * (activeSec / 3600);
  let wide = false;

  // Cross-check with the per-rep measurement where one exists. If the two
  // methods differ by more than 2x, show the lower one with a wider range.
  const perRep = PER_REP_KCAL_PER_KG[s.exercise];
  const rate = perRep ? (s.easier ? perRep.easy : perRep.full) : null;
  if (rate && !isHold) {
    const byReps = rate * weightKg * s.reps;
    if (byReps > 0 && kcal > 0 && (kcal / byReps > 2 || byReps / kcal > 2)) {
      kcal = Math.min(kcal, byReps);
      wide = true;
    }
  }
  // About +/-30% or more (wearables are off by 27-93%; between-person spread in
  // bodyweight studies is 18-28%), skewed up because group METs under-state slow strict reps.
  const low = kcal * (wide ? 0.6 : 0.7);
  const high = kcal * (wide ? 1.5 : 1.4);
  return { kcal, low, high, met, wide };
}

/** Sum several sets; the range adds up too. */
export function sumEstimates(list: CalorieEstimate[]): CalorieEstimate {
  const total = list.reduce(
    (a, e) => ({ kcal: a.kcal + e.kcal, low: a.low + e.low, high: a.high + e.high, met: 0, wide: a.wide || e.wide }),
    { kcal: 0, low: 0, high: 0, met: 0, wide: false } as CalorieEstimate,
  );
  return total;
}

/** Round for display: nearest 5, nearest 10 from 100 up; below 5 is "under 5". */
export function roundKcal(x: number): number {
  if (x < 5) return 0;
  if (x < 100) return Math.round(x / 5) * 5;
  return Math.round(x / 10) * 10;
}

export interface CalorieText {
  /** "About 35 kcal" or "Under 5 kcal" */
  headline: string;
  /** "roughly 25 to 50" (empty when under 5) */
  range: string;
  /** "Active calories, estimated for 60 kg. Real burn varies by 30% or more." */
  note: string;
}

export function describe(e: CalorieEstimate, weightKg: number, defaulted: boolean): CalorieText {
  const mid = roundKcal(e.kcal);
  const lo = roundKcal(e.low);
  const hi = roundKcal(e.high);
  const headline = mid === 0 ? 'Under 5 kcal' : `About ${mid} kcal`;
  const range = mid === 0 || lo === hi ? '' : `roughly ${lo} to ${hi}`;
  const who = defaulted ? `estimated for ${weightKg} kg (add your weight for a closer number)` : `estimated for ${weightKg} kg`;
  return {
    headline,
    range,
    note: `Active calories, ${who}. Real burn varies by 30% or more.`,
  };
}
