// SHARED contract between the camera/workout side and the voice side.
// Change only by agreement.
export type ExerciseId = 'squat'|'pushup'|'bicep_curl'|'overhead_press'|'plank'|'lunge'|'jumping_jack';
export type FaultId = 'shallow'|'torso_lean'|'hips_sag'|'hips_pike'|'elbow_drift'|'incomplete_lockout'|'half_rep'|'too_fast'|'uneven_arms';
export type CoachEvent =
  | { type: 'framing'; ok: boolean; hint?: 'step_back'|'turn_side'|'face_camera'|'more_light' }
  | { type: 'rep'; exercise: ExerciseId; count: number; faults: FaultId[] }
  | { type: 'set_done'; summary: SetSummary };
export interface SetSummary {
  exercise: ExerciseId; reps: number; targetReps: number; durationSec: number;
  faultsByRep: Record<number, FaultId[]>;   // e.g. {7:['shallow'],8:['shallow']}
  avgDepthDeg?: number;
}
export type Command = 'START'|'NEXT'|'PAUSE'|'RESUME'|'REPEAT'|'SKIP'|'EASIER'|'DONE';
