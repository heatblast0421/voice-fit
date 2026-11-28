import { describe, expect, it } from 'vitest';
import type { ExerciseId } from '../events';
import { dist, frameFor, ik, LIMB, SEG_SLOTS, VIEW, VIEWBOX, type Pt } from './demoFrames';

const EXERCISES: ExerciseId[] = ['squat', 'pushup', 'lunge', 'jumping_jack', 'plank'];
const PHASES = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

describe('demo figures', () => {
  for (const ex of EXERCISES) {
    for (const easier of [false, true]) {
      it(`${ex}${easier ? ' (easier)' : ''}: stays inside the picture and fits the segment slots`, () => {
        for (const s of PHASES) {
          const f = frameFor(ex, s, easier);
          expect(f.segs.length).toBeLessThanOrEqual(SEG_SLOTS);
          const pts: Pt[] = [f.head, ...f.segs.flatMap((g) => [g.a, g.b])];
          for (const [x, y] of pts) {
            expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
            expect(x).toBeGreaterThanOrEqual(4);
            expect(x).toBeLessThanOrEqual(VIEW.w - 4);
            expect(y).toBeGreaterThanOrEqual(4);
            expect(y).toBeLessThanOrEqual(VIEW.ground + 1);
          }
        }
      });
    }
  }

  it('every figure fits inside its own (zoomed) view, with room for the stroke', () => {
    for (const ex of EXERCISES) {
      const [vx, vy, vw, vh] = VIEWBOX[ex];
      expect(vw / vh).toBeCloseTo(VIEW.w / VIEW.h, 1); // same proportions, so the card never changes shape
      for (const easier of [false, true]) {
        for (const s of PHASES) {
          const f = frameFor(ex, s, easier);
          for (const [x, y] of [f.head, ...f.segs.flatMap((g) => [g.a, g.b])]) {
            expect(x, `${ex} x`).toBeGreaterThanOrEqual(vx + 8);
            expect(x, `${ex} x`).toBeLessThanOrEqual(vx + vw - 8);
            expect(y, `${ex} y`).toBeGreaterThanOrEqual(vy + 8);
            expect(y, `${ex} y`).toBeLessThanOrEqual(vy + vh - 4);
          }
        }
      }
    }
  });

  it('squat: limb lengths never change while moving (forward kinematics)', () => {
    for (const s of PHASES) {
      const [shin, thigh, torso] = frameFor('squat', s, false).segs.slice(0, 3);
      expect(dist(shin.a, shin.b)).toBeCloseTo(LIMB.SHIN, 5);
      expect(dist(thigh.a, thigh.b)).toBeCloseTo(LIMB.THIGH, 5);
      expect(dist(torso.a, torso.b)).toBeCloseTo(LIMB.TORSO, 5);
    }
  });

  it('squat: the feet stay planted and the hips go down and back', () => {
    const top = frameFor('squat', 0, false);
    const bottom = frameFor('squat', 1, false);
    expect(top.segs[0].a).toEqual(bottom.segs[0].a); // ankle
    expect(bottom.segs[1].b[1]).toBeGreaterThan(top.segs[1].b[1]); // hip lower
    expect(bottom.segs[1].b[0]).toBeLessThan(top.segs[1].b[0]); // hip further back
  });

  it('chair squat draws a chair; the full squat does not', () => {
    expect(frameFor('squat', 1, true).segs.some((g) => g.kind === 'prop')).toBe(true);
    expect(frameFor('squat', 1, false).segs.some((g) => g.kind === 'prop')).toBe(false);
  });

  it('push-up: hands and feet stay planted, arms keep their length, the body stays one straight line', () => {
    for (const s of PHASES) {
      const f = frameFor('pushup', s, false);
      const [forearm, upper, body] = f.segs;
      expect(forearm.a).toEqual([148, 150]); // wrist never moves
      expect(body.b).toEqual([40, 150]); // ankle never moves
      expect(Math.abs(dist(forearm.a, forearm.b) - LIMB.FOREARM)).toBeLessThan(0.05);
      expect(Math.abs(dist(upper.a, upper.b) - LIMB.UPPER_ARM)).toBeLessThan(0.05);
      expect(dist(body.a, body.b)).toBeCloseTo(LIMB.SHIN + LIMB.THIGH + LIMB.TORSO, 4);
    }
    const top = frameFor('pushup', 0, false).segs[2].a;
    const bottom = frameFor('pushup', 1, false).segs[2].a;
    expect(bottom[1]).toBeGreaterThan(top[1] + 20); // the chest really lowers
  });

  it('knee push-up pivots on the knees with the shins on the floor', () => {
    const f = frameFor('pushup', 0.5, true);
    const shin = f.segs[3];
    expect(shin.a[1]).toBe(VIEW.ground);
    expect(shin.b[1]).toBe(VIEW.ground);
  });

  it('plank: one straight line from head to heels, elbows under the shoulders', () => {
    for (const s of PHASES) {
      const f = frameFor('plank', s, false);
      const [forearm, upper, body] = f.segs;
      expect(upper.a[0]).toBeCloseTo(upper.b[0], 5); // upper arm vertical
      expect(forearm.a[1]).toBe(146);
      // head lies on the line through shoulder and ankle
      const cross = (f.head[0] - body.b[0]) * (body.a[1] - body.b[1]) - (f.head[1] - body.b[1]) * (body.a[0] - body.b[0]);
      expect(Math.abs(cross)).toBeLessThan(1e-6);
    }
  });

  it('lunge: both feet stay planted; the hips travel down', () => {
    const top = frameFor('lunge', 0, false);
    const bottom = frameFor('lunge', 1, false);
    expect(top.segs[1].b).toEqual(bottom.segs[1].b); // front ankle
    expect(top.segs[3].b).toEqual(bottom.segs[3].b); // back ankle
    expect(bottom.segs[0].a[1]).toBeGreaterThan(top.segs[0].a[1] + 20);
  });

  it('lunge: the front knee bends forward, over the front foot', () => {
    const f = frameFor('lunge', 1, false);
    const frontKnee = f.segs[0].b;
    const frontAnkle = f.segs[1].b;
    expect(frontKnee[0]).toBeGreaterThan(f.segs[0].a[0]); // forward of the hip
    expect(Math.abs(frontKnee[0] - frontAnkle[0])).toBeLessThan(15); // roughly over the ankle
  });

  it('jumping jacks: arms rise above the head and legs spread, symmetrically', () => {
    const closed = frameFor('jumping_jack', 0, false);
    const open = frameFor('jumping_jack', 1, false);
    const handY = (f: ReturnType<typeof frameFor>) => f.segs[3].b[1];
    expect(handY(closed)).toBeGreaterThan(closed.head[1]); // hands down by the hips
    expect(handY(open)).toBeLessThan(open.head[1]); // hands above the head
    const [, , , aL, aR, lL, lR] = open.segs;
    expect(aL.b[0] + aR.b[0]).toBeCloseTo(260, 5); // mirror images about the centre line
    expect(lL.b[0] + lR.b[0]).toBeCloseTo(260, 5);
    expect(lR.b[0] - lL.b[0]).toBeGreaterThan(closed.segs[6].b[0] - closed.segs[5].b[0]);
  });

  it('jumping jacks: the feet stay on the floor as the legs spread', () => {
    for (const s of PHASES) {
      const f = frameFor('jumping_jack', s, true); // no hop
      const [, , , , , lL, lR] = f.segs;
      expect(lL.b[1]).toBeCloseTo(VIEW.ground, 4);
      expect(lR.b[1]).toBeCloseTo(VIEW.ground, 4);
    }
  });

  it('step jacks do not hop; full jacks do', () => {
    expect(frameFor('jumping_jack', 0.5, false).head[1]).toBeLessThan(frameFor('jumping_jack', 0.5, true).head[1]);
  });

  it('ik reaches its target when possible and straightens when it cannot', () => {
    const a: Pt = [0, 0];
    const knee = ik(a, [30, 40], 36, 34, -1);
    expect(dist(a, knee)).toBeCloseTo(36, 5);
    expect(dist(knee, [30, 40])).toBeCloseTo(34, 5);
    const far = ik(a, [200, 0], 36, 34, -1);
    expect(Math.abs(far[1])).toBeLessThan(1.5); // straight toward the target
  });
});
