import type { FramingHint } from '../events';
import { dist, LM, mid, type Pose } from '../pose/geometry';
import { FRAMING } from '../exercises/config';

// Left/right partner of each paired landmark. In a side view the far-side
// joint is hidden behind the body, so seeing either one of a pair is enough.
const PARTNER: Record<number, number> = {
  [LM.lShoulder]: LM.rShoulder,
  [LM.rShoulder]: LM.lShoulder,
  [LM.lElbow]: LM.rElbow,
  [LM.rElbow]: LM.lElbow,
  [LM.lWrist]: LM.rWrist,
  [LM.rWrist]: LM.lWrist,
  [LM.lHip]: LM.rHip,
  [LM.rHip]: LM.lHip,
  [LM.lKnee]: LM.rKnee,
  [LM.rKnee]: LM.lKnee,
  [LM.lAnkle]: LM.rAnkle,
  [LM.rAnkle]: LM.lAnkle,
};

function inView(pose: Pose, i: number): boolean {
  const pt = pose.pts[i];
  const m = FRAMING.edgeMargin;
  const nx = pt.x / pose.width;
  const ny = pt.y / pose.height;
  return pt.v >= FRAMING.minVisibility && nx >= m && nx <= 1 - m && ny >= m && ny <= 1 - m;
}

/**
 * How sure the tracker is about the joints this exercise needs (0-1): the mean
 * visibility of the required points, taking the better of each left/right pair
 * in a side view. Used to keep shaky reps from triggering corrections.
 */
export function frameConfidence(pose: Pose | null, required: number[], view: 'side' | 'front'): number {
  if (!pose || required.length === 0) return 0;
  let sum = 0;
  for (const i of required) {
    const partner = PARTNER[i];
    const v = pose.pts[i].v;
    sum += view === 'side' && partner !== undefined ? Math.max(v, pose.pts[partner].v) : v;
  }
  return sum / required.length;
}

/** Checks one frame: is the whole body in view, and is the person turned the right way? */
export function checkFrame(pose: Pose | null, required: number[], view: 'side' | 'front'): FramingHint | null {
  if (!pose) return 'no_person';
  for (const i of required) {
    const partner = PARTNER[i];
    const ok = inView(pose, i) || (view === 'side' && partner !== undefined && inView(pose, partner));
    if (!ok) return 'step_back';
  }
  const p = pose.pts;
  const torso = dist(mid(p[LM.lShoulder], p[LM.rShoulder]), mid(p[LM.lHip], p[LM.rHip]));
  if (torso < 1) return 'step_back';
  const ratio = Math.abs(p[LM.lShoulder].x - p[LM.rShoulder].x) / torso;
  if (view === 'side' && ratio > FRAMING.sideMaxShoulderRatio) return 'turn_side';
  if (view === 'front' && ratio < FRAMING.frontMinShoulderRatio) return 'face_camera';
  return null;
}

/**
 * Turns per-frame checks into a steady "ready" state: the body must be framed
 * for `readyAfterMs` before counting starts, and out of frame for
 * `lostAfterMs` before counting pauses. Stops flicker from one bad frame.
 */
export class FramingGate {
  ready = false;
  hint: FramingHint | null = 'no_person';
  private okSince: number | null = null;
  private badSince: number | null = null;

  update(frameHint: FramingHint | null, tMs: number): { ready: boolean; hint: FramingHint | null; changed: boolean } {
    const wasReady = this.ready;
    if (frameHint === null) {
      this.badSince = null;
      if (this.okSince === null) this.okSince = tMs;
      if (!this.ready && tMs - this.okSince >= FRAMING.readyAfterMs) this.ready = true;
      if (this.ready) this.hint = null;
    } else {
      this.okSince = null;
      if (this.badSince === null) this.badSince = tMs;
      if (this.ready && tMs - this.badSince >= FRAMING.lostAfterMs) this.ready = false;
      if (!this.ready) this.hint = frameHint;
    }
    return { ready: this.ready, hint: this.hint, changed: wasReady !== this.ready };
  }

  reset(): void {
    this.ready = false;
    this.hint = 'no_person';
    this.okSince = null;
    this.badSince = null;
  }
}
