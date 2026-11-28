import type { ExerciseEvent, ExerciseId, FaultId } from '../events';
import type { Pose } from '../pose/geometry';
import type { Line } from '../coach/lines';

export interface AnalyzerOutput {
  events: ExerciseEvent[];
  liveFaults: FaultId[]; // faults visible right now (colours the skeleton red)
  metricLabel: string; // e.g. "knee"
  metricValue: number | null; // e.g. current knee angle, for tuning on screen
}

export interface Analyzer {
  readonly id: ExerciseId;
  update(pose: Pose, tMs: number): AnalyzerOutput;
  setEasier(on: boolean): void;
  reset(): void;
}

export interface ExerciseInfo {
  id: ExerciseId;
  name: string; // English display name
  view: 'side' | 'front';
  kind: 'reps' | 'hold';
  blurb: string; // short English description for cards
  setupText: string; // on-screen setup instruction (English)
  points: string[]; // three key points shown beside the demo (English)
  setupHint: Line; // what the coach says about placing the phone
  required: number[]; // landmark indices that must be visible
  easierName: string;
}

/** Score a rep: start at 100 and subtract per fault. */
export function scoreRep(faults: FaultId[], depthShortfallDeg = 0): number {
  let s = 100;
  for (const f of faults) {
    if (f === 'shallow') s -= Math.min(40, 15 + depthShortfallDeg);
    else s -= 20;
  }
  return Math.max(0, Math.round(s));
}
