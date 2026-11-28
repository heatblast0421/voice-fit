import type { ExerciseId } from '../events';

// Stick-figure poses for the exercise demo animations. Pure geometry, no
// drawing: every limb is built from fixed lengths (forward kinematics), and
// where hands or feet stay planted on the floor a two-link solver finds the
// elbow or knee, so limbs never stretch while the figure moves.
//
// `s` is the phase of one repetition: 0 = start position, 1 = bottom / far end.

export type Pt = [number, number];
export type SegKind = 'limb' | 'key' | 'prop' | 'guide';
export interface Seg {
  a: Pt;
  b: Pt;
  kind: SegKind;
}
export interface Frame {
  segs: Seg[];
  head: Pt;
}

export const VIEW = { w: 260, h: 170, ground: 150 };

/**
 * Crop of the picture for each exercise, all with the same proportions as VIEW.
 * Floor exercises are low and wide, so they get a closer crop to fill the card.
 */
export const VIEWBOX: Record<ExerciseId, [number, number, number, number]> = {
  squat: [0, 0, 260, 170],
  lunge: [0, 0, 260, 170],
  jumping_jack: [0, 0, 260, 170],
  pushup: [8, 52, 200, 131],
  plank: [8, 52, 200, 131],
};
const G = VIEW.ground;

// Limb lengths (px in the 260 x 170 view)
const SHIN = 34;
const THIGH = 36;
const TORSO = 46;
const UPPER_ARM = 22;
const FOREARM = 22;
const HEAD_OFFSET = 15;

const rad = (d: number) => (d * Math.PI) / 180;
const lerp = (a: number, b: number, s: number) => a + (b - a) * s;
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Point `len` away from p at `deg` from straight up (positive = toward +x). */
const fk = (p: Pt, len: number, deg: number): Pt => [p[0] + len * Math.sin(rad(deg)), p[1] - len * Math.cos(rad(deg))];

/**
 * Joint (knee or elbow) of a two-link limb reaching from a to b. `sign` picks
 * the side the joint bends toward: for a limb pointing down, -1 bends toward +x.
 * If b is out of reach the limb straightens.
 */
export function ik(a: Pt, b: Pt, l1: number, l2: number, sign: 1 | -1): Pt {
  const theta = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const d = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, dist(a, b)));
  const alpha = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
  return [a[0] + l1 * Math.cos(theta + sign * alpha), a[1] + l1 * Math.sin(theta + sign * alpha)];
}

const seg = (a: Pt, b: Pt, kind: SegKind = 'limb'): Seg => ({ a, b, kind });

function squat(s: number, easier: boolean): Frame {
  // Chair squat for the easier version: slightly shallower, with a chair to sit back to.
  const a1 = lerp(0, easier ? 20 : 28, s); // shin leans forward
  const a2 = lerp(0, easier ? -77 : -68, s); // thigh goes back toward the hips
  const a3 = lerp(0, easier ? 28 : 32, s); // torso leans forward
  const ankle: Pt = [120, G];
  const knee = fk(ankle, SHIN, a1);
  const hip = fk(knee, THIGH, a2);
  const shoulder = fk(hip, TORSO, a3);
  const elbow = fk(shoulder, UPPER_ARM, 90); // arms reach forward for balance
  const wrist = fk(elbow, FOREARM, 90);
  const segs: Seg[] = [
    seg(ankle, knee),
    seg(knee, hip),
    seg(hip, shoulder, 'key'),
    seg(shoulder, elbow),
    seg(elbow, wrist),
    seg(ankle, [ankle[0] + 16, G]),
  ];
  if (easier) {
    segs.push(seg([66, 113], [108, 113], 'prop'), seg([66, 113], [66, 78], 'prop'), seg([70, 113], [70, G], 'prop'), seg([104, 113], [104, G], 'prop'));
  }
  return { segs, head: fk(shoulder, HEAD_OFFSET, a3) };
}

function pushup(s: number, easier: boolean): Frame {
  // Full: feet are the pivot. Knee push-up: the knees are the pivot, shins on the floor.
  const wrist: Pt = easier ? [142, G] : [148, G];
  const pivot: Pt = easier ? [70, G] : [40, G];
  const reach = easier ? THIGH + TORSO : SHIN + THIGH + TORSO; // pivot to shoulder
  const dy = lerp(easier ? 40 : 44, 18, s); // shoulder height above the floor
  const phi = Math.asin(dy / reach);
  const along = (d: number): Pt => [pivot[0] + d * Math.cos(phi), pivot[1] - d * Math.sin(phi)];
  const shoulder = along(reach);
  const elbow = ik(shoulder, wrist, UPPER_ARM, FOREARM, 1); // elbow points back
  const segs: Seg[] = [seg(wrist, elbow), seg(elbow, shoulder), seg(shoulder, pivot, 'key')];
  if (easier) segs.push(seg(pivot, [pivot[0] - SHIN, G]));
  return { segs, head: along(reach + HEAD_OFFSET) };
}

function plank(s: number): Frame {
  // On the forearms, elbows under the shoulders; a small breathing movement.
  const elbow: Pt = [150, 146];
  const shoulder: Pt = [150, 124 + 1.4 * s];
  const length = SHIN + THIGH + TORSO;
  const ax = shoulder[0] - Math.sqrt(length * length - (G - shoulder[1]) ** 2);
  const ankle: Pt = [ax, G];
  const ux = (shoulder[0] - ankle[0]) / length;
  const uy = (shoulder[1] - ankle[1]) / length;
  const head: Pt = [shoulder[0] + ux * HEAD_OFFSET, shoulder[1] + uy * HEAD_OFFSET];
  return {
    segs: [
      seg(elbow, [elbow[0] + 24, 146]),
      seg(elbow, shoulder),
      seg(shoulder, ankle, 'key'),
      seg(ankle, [head[0] + 30 * ux, head[1] + 30 * uy], 'guide'),
    ],
    head,
  };
}

function lunge(s: number, easier: boolean): Frame {
  // Split stance, feet planted; the hips travel down and up.
  const front: Pt = [160, G];
  const back: Pt = [92, G];
  const hip: Pt = [lerp(126, 124, s), lerp(88, easier ? 104 : 114, s)];
  const frontKnee = ik(hip, front, THIGH, SHIN, -1);
  const backKnee = ik(hip, back, THIGH, SHIN, -1);
  const shoulder = fk(hip, TORSO, 4);
  const elbow = fk(shoulder, UPPER_ARM, 170);
  const wrist = fk(elbow, FOREARM, 175);
  return {
    segs: [
      seg(hip, frontKnee),
      seg(frontKnee, front),
      seg(hip, backKnee),
      seg(backKnee, back),
      seg(hip, shoulder, 'key'),
      seg(shoulder, elbow),
      seg(elbow, wrist),
      seg(front, [front[0] + 14, G]),
      seg(back, [back[0] + 14, G]),
    ],
    head: fk(shoulder, HEAD_OFFSET, 4),
  };
}

function jumpingJack(s: number, easier: boolean): Frame {
  // Front view. Step jacks (easier): no hop, arms a little lower. The hips drop
  // as the legs spread, so the feet stay on the floor.
  const LEG = 62;
  const TRUNK = 40;
  const ARM = 36;
  const cx = 130;
  const legDeg = lerp(3, 20, s);
  const armDeg = lerp(8, easier ? 145 : 160, s); // from hanging down
  const hop = easier ? 0 : -6 * Math.sin(Math.PI * s);
  const hipY = G - LEG * Math.cos(rad(legDeg)) + hop;
  const shY = hipY - TRUNK;
  const arm = (p: Pt, sign: 1 | -1): Pt => [p[0] + sign * ARM * Math.sin(rad(armDeg)), p[1] + ARM * Math.cos(rad(armDeg))];
  const leg = (p: Pt, sign: 1 | -1): Pt => [p[0] + sign * LEG * Math.sin(rad(legDeg)), p[1] + LEG * Math.cos(rad(legDeg))];
  const sL: Pt = [cx - 13, shY];
  const sR: Pt = [cx + 13, shY];
  const hL: Pt = [cx - 8, hipY];
  const hR: Pt = [cx + 8, hipY];
  return {
    segs: [
      seg([cx, shY], [cx, hipY], 'key'),
      seg(sL, sR),
      seg(hL, hR),
      seg(sL, arm(sL, -1)),
      seg(sR, arm(sR, 1)),
      seg(hL, leg(hL, -1)),
      seg(hR, leg(hR, 1)),
    ],
    head: [cx, shY - 13],
  };
}

/** Pose of the demo figure. `s` = 0..1 through one repetition. */
export function frameFor(exercise: ExerciseId, s: number, easier: boolean): Frame {
  switch (exercise) {
    case 'squat':
      return squat(s, easier);
    case 'pushup':
      return pushup(s, easier);
    case 'plank':
      return plank(s);
    case 'lunge':
      return lunge(s, easier);
    case 'jumping_jack':
      return jumpingJack(s, easier);
  }
}

/** Seconds per repetition for the demo (jacks are quick, strength moves slow and clear). */
export const DEMO_PERIOD_S: Record<ExerciseId, number> = {
  squat: 3.6,
  pushup: 3.2,
  plank: 3.6,
  lunge: 3.8,
  jumping_jack: 1.1,
};

export const SEG_SLOTS = 12; // more than any frame needs
export const LIMB = { SHIN, THIGH, TORSO, UPPER_ARM, FOREARM };
