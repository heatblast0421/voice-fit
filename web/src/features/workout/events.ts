// Shared types between the camera side (pose + rules) and the voice/coach side.

export type ExerciseId = 'squat' | 'pushup' | 'lunge' | 'jumping_jack' | 'plank';

export type FaultId =
  | 'shallow' // not enough range at the bottom (squat, push-up, lunge)
  | 'torso_lean' // chest folding far forward (squat, lunge)
  | 'hips_sag' // hips below the shoulder-ankle line (push-up, plank)
  | 'hips_pike' // hips above the line (push-up, plank)
  | 'no_lockout' // came part-way up and went down again: rep not counted
  | 'one_leg' // jumping jack: only one foot went out, rep not counted
  | 'arms_low' // jumping jack: hands not overhead
  | 'legs_narrow'; // jumping jack: feet barely apart

export type FramingHint = 'no_person' | 'step_back' | 'turn_side' | 'face_camera';

export interface RepEvent {
  type: 'rep';
  count: number;
  faults: FaultId[];
  score: number; // 0-100 form score for this rep
  bottomDeg?: number; // deepest angle of the main joint this rep (for fatigue checks)
}

export interface HoldEvent {
  type: 'hold';
  seconds: number; // whole seconds held in position so far
  faults: FaultId[]; // faults present right now
}

/** The user came part-way up and went down again, so no rep was counted. */
export interface PartialEvent {
  type: 'partial';
}

export type ExerciseEvent = RepEvent | HoldEvent | PartialEvent;

export interface SetSummary {
  exercise: ExerciseId;
  reps: number; // for plank: seconds held
  cleanReps: number; // for plank: seconds held with good form
  avgScore: number;
  faultCounts: Partial<Record<FaultId, number>>;
  durationSec: number;
  activeSec?: number; // seconds actually in position and exercising (for calories)
  easier: boolean;
  at: string; // ISO date
}
