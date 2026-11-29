import { describe, expect, it } from 'vitest';
import type { Pose } from '../pose/geometry';
import { JumpingJackAnalyzer } from './jumpingJack';

// Front-view pose in pixels: shoulders 100 px apart around x = 300.
function pose(o: { lAnkle: number; rAnkle: number; handsY: number }): Pose {
  const pts = Array.from({ length: 33 }, () => ({ x: 300, y: 300, v: 1 }));
  const set = (i: number, x: number, y: number) => (pts[i] = { x, y, v: 1 });
  set(0, 300, 100); // nose
  set(11, 250, 160); set(12, 350, 160); // shoulders
  set(15, 240, o.handsY); set(16, 360, o.handsY); // wrists
  set(23, 270, 320); set(24, 330, 320); // hips
  set(27, o.lAnkle, 560); set(28, o.rAnkle, 560); // ankles
  return { pts, width: 600, height: 600 };
}
const closed = pose({ lAnkle: 280, rAnkle: 320, handsY: 330 });

function run(a: JumpingJackAnalyzer, frames: Pose[]) {
  const reps = [];
  const live = new Set<string>();
  for (const f of frames) {
    const out = a.update(f);
    reps.push(...out.events.filter((e) => e.type === 'rep'));
    out.liveFaults.forEach((x) => live.add(x));
  }
  return { reps, live };
}

describe('JumpingJackAnalyzer', () => {
  it('counts a real jack: both feet out, hands overhead', () => {
    const open = pose({ lAnkle: 220, rAnkle: 380, handsY: 60 });
    const { reps, live } = run(new JumpingJackAnalyzer(), [closed, open, open, closed]);
    expect(reps).toHaveLength(1);
    expect(reps[0]).toMatchObject({ faults: [] });
    expect(live.size).toBe(0);
  });

  it('does not count one leg stepping out with the arms down', () => {
    const oneLeg = pose({ lAnkle: 280, rAnkle: 420, handsY: 330 });
    const a = new JumpingJackAnalyzer();
    const { reps, live } = run(a, [closed, oneLeg, oneLeg, closed, closed]);
    expect(reps).toHaveLength(0);
    expect(a.count).toBe(0);
    expect(live.has('one_leg')).toBe(true);
  });

  it('does not count one leg out even with the arms up', () => {
    const oneLeg = pose({ lAnkle: 280, rAnkle: 420, handsY: 60 });
    const { reps, live } = run(new JumpingJackAnalyzer(), [closed, oneLeg, closed]);
    expect(reps).toHaveLength(0);
    expect(live.has('one_leg')).toBe(true);
  });

  it('does not count both feet out with the arms left down', () => {
    const open = pose({ lAnkle: 220, rAnkle: 380, handsY: 330 });
    const { reps, live } = run(new JumpingJackAnalyzer(), [closed, open, closed]);
    expect(reps).toHaveLength(0);
    expect(live.has('arms_low')).toBe(true);
  });

  it('counts but cues when hands stop between shoulders and head', () => {
    const open = pose({ lAnkle: 220, rAnkle: 380, handsY: 130 });
    const { reps } = run(new JumpingJackAnalyzer(), [closed, open, closed]);
    expect(reps).toHaveLength(1);
    expect(reps[0]).toMatchObject({ faults: ['arms_low'] });
  });

  it('step jacks (easier) allow one foot at a time, arms still up', () => {
    const a = new JumpingJackAnalyzer();
    a.setEasier(true);
    const step = pose({ lAnkle: 280, rAnkle: 420, handsY: 60 });
    expect(run(a, [closed, step, closed]).reps).toHaveLength(1);
  });
});
