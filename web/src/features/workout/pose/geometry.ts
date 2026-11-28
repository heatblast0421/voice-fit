// Plain 2D geometry on body points in pixel space (x right, y down).

export interface Point {
  x: number;
  y: number;
  v: number; // visibility 0-1 from the pose model
}

/** A pose in pixels: 33 points in MediaPipe order, plus the frame size. */
export interface Pose {
  pts: Point[];
  width: number;
  height: number;
}

// MediaPipe Pose landmark indices we use.
export const LM = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28,
} as const;

const DEG = 180 / Math.PI;

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) };
}

/** Angle at b (degrees, 0-180) between the segments b->a and b->c. */
export function angleAt(a: Point, b: Point, c: Point): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (n === 0) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n));
  return Math.acos(cos) * DEG;
}

/** Angle (degrees, 0-180) between the segment from->to and straight up. */
export function angleFromVertical(from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const n = Math.hypot(dx, dy);
  if (n === 0) return 0;
  return Math.acos(Math.max(-1, Math.min(1, -dy / n))) * DEG;
}

/** Angle (degrees, 0-90) between the segment a->b and the horizontal. */
export function angleFromHorizontal(a: Point, b: Point): number {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx === 0 && dy === 0) return 0;
  return Math.atan2(dy, dx) * DEG;
}

export type Side = 'left' | 'right';

/** In a side view, pick the body side facing the camera (the more visible one). */
export function visibleSide(p: Pose): Side {
  const { pts } = p;
  const l = pts[LM.lShoulder].v + pts[LM.lHip].v + pts[LM.lKnee].v + pts[LM.lAnkle].v;
  const r = pts[LM.rShoulder].v + pts[LM.rHip].v + pts[LM.rKnee].v + pts[LM.rAnkle].v;
  return l >= r ? 'left' : 'right';
}

export function sidePoints(p: Pose, side: Side) {
  const s = side === 'left';
  return {
    shoulder: p.pts[s ? LM.lShoulder : LM.rShoulder],
    hip: p.pts[s ? LM.lHip : LM.rHip],
    knee: p.pts[s ? LM.lKnee : LM.rKnee],
    ankle: p.pts[s ? LM.lAnkle : LM.rAnkle],
    wrist: p.pts[s ? LM.lWrist : LM.rWrist],
  };
}

/** Convert MediaPipe normalized landmarks to a pixel-space Pose. */
export function toPose(
  landmarks: { x: number; y: number; visibility?: number }[],
  width: number,
  height: number,
): Pose {
  return {
    width,
    height,
    pts: landmarks.map((l) => ({ x: l.x * width, y: l.y * height, v: l.visibility ?? 0 })),
  };
}
