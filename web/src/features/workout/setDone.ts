import type { SetSummary } from './events';
import { EXERCISES } from './exercises';
import { DEFAULT_WEIGHT_KG, estimateSet, roundKcal } from './coach/calories';

/** What the host app receives once per finished set (to log it in the food diary as exercise). */
export interface SetDoneEvent {
  /** Exercise id, e.g. "squat", "plank". */
  exercise: string;
  /** Human name, e.g. "Squats". */
  name: string;
  /** Reps counted; for a hold (plank) this is the seconds held. */
  reps: number;
  /** Always 1: the event is sent once per set. */
  sets: number;
  /** Wall-clock length of the set, in seconds. */
  durationSec: number;
  /** Seconds actually in position and exercising (what the calorie estimate uses). */
  activeSec?: number;
  /** Active-calorie range, rounded exactly as the set summary card shows it. */
  kcalLow: number;
  kcalHigh: number;
}

/** A usable body weight, or null. */
export function validWeight(kg: number | null | undefined): number | null {
  return typeof kg === 'number' && Number.isFinite(kg) && kg > 0 ? kg : null;
}

/** Build the host event for a finished set, or null when nothing was counted (nothing worth logging). */
export function toSetDoneEvent(s: SetSummary, weightKg: number | null | undefined): SetDoneEvent | null {
  if (!(s.reps > 0)) return null;
  const kg = validWeight(weightKg) ?? DEFAULT_WEIGHT_KG;
  const est = estimateSet(s, kg);
  return {
    exercise: s.exercise,
    name: EXERCISES[s.exercise].name,
    reps: s.reps,
    sets: 1,
    durationSec: s.durationSec,
    ...(s.activeSec !== undefined ? { activeSec: s.activeSec } : {}),
    kcalLow: roundKcal(est.low),
    kcalHigh: roundKcal(est.high),
  };
}
