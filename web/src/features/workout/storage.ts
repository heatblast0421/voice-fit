import type { ExerciseId, SetSummary } from './events';

// Set history on this device only. Every access is guarded: storage can be
// missing (private windows, blocked site data) and the app must still work.

const KEY = 'bolofit.history.v1';

export function loadHistory(): SetSummary[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SetSummary[]) : [];
  } catch {
    return [];
  }
}

export function saveSet(s: SetSummary): void {
  try {
    const all = loadHistory();
    all.push(s);
    localStorage.setItem(KEY, JSON.stringify(all.slice(-200)));
  } catch {
    /* storage unavailable: skip */
  }
}

export function lastSet(exercise: ExerciseId): SetSummary | null {
  const all = loadHistory().filter((s) => s.exercise === exercise);
  return all.length ? all[all.length - 1] : null;
}

// --- Profile (body weight for calorie estimates), also on this device only ---

const PROFILE_KEY = 'bolofit.profile.v1';

export interface Profile {
  /** Body weight in kg; null until the user tells us. */
  weightKg: number | null;
  /** Show calorie estimates (on by default, can be hidden). */
  showCalories: boolean;
}

export const WEIGHT_MIN_KG = 30;
export const WEIGHT_MAX_KG = 200;

/**
 * Interpret what the user has typed in the weight box so far.
 * `partial` means "still typing" (e.g. "7" on the way to "72"): keep the text, change nothing.
 */
export function parseWeightInput(text: string): { kind: 'valid'; kg: number } | { kind: 'empty' } | { kind: 'partial' } {
  const t = text.trim();
  if (t === '') return { kind: 'empty' };
  const kg = Number(t);
  if (Number.isFinite(kg) && kg >= WEIGHT_MIN_KG && kg <= WEIGHT_MAX_KG) return { kind: 'valid', kg };
  return { kind: 'partial' };
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { weightKg: null, showCalories: true };
    const p = JSON.parse(raw) as Partial<Profile>;
    const w = typeof p.weightKg === 'number' ? p.weightKg : null;
    return {
      weightKg: w !== null && w >= WEIGHT_MIN_KG && w <= WEIGHT_MAX_KG ? w : null,
      showCalories: p.showCalories !== false,
    };
  } catch {
    return { weightKg: null, showCalories: true };
  }
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: skip */
  }
}
