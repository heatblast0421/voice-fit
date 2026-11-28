import { describe, expect, it } from 'vitest';
import { StallWatcher, STALL } from './stall';

const run = (w: StallWatcher, from: number, sec: number, motion: number) => {
  const out = [];
  for (let t = from; t < from + sec * 1000; t += 100) {
    const d = w.tick(t, motion);
    if (d) out.push({ t, d });
  }
  return out;
};

describe('StallWatcher', () => {
  it('gives a how-to cue after sustained movement without a rep, then spaces them out', () => {
    const w = new StallWatcher('squat');
    w.onProgress(0);
    const out = run(w, 0, 40, 0.5);
    expect(out.length).toBeGreaterThanOrEqual(2);
    expect(out.length).toBeLessThanOrEqual(STALL.maxNudges);
    expect(out[0].t).toBeGreaterThanOrEqual(STALL.movingSecBeforeNudge * 1000);
    expect(out[0].t).toBeLessThan(6000);
    expect(out[1].t - out[0].t).toBeGreaterThanOrEqual(STALL.nudgeGapSec * 1000);
    expect(out[0].d.say.en).toMatch(/knees/i);
  });
  it('stays quiet when reps are counting', () => {
    const w = new StallWatcher('squat');
    let said = 0;
    for (let t = 0; t < 40000; t += 100) {
      if (t % 3000 === 0) w.onProgress(t);
      if (w.tick(t, 0.5)) said++;
    }
    expect(said).toBe(0);
  });
  it('prompts a few times, spaced out, when the user just stands there; never for planks moving', () => {
    const w = new StallWatcher('squat');
    const out = run(w, 0, 60, 0.001);
    expect(out).toHaveLength(STALL.maxStillPrompts);
    expect(out[0].t).toBeLessThan(6000);
    expect(out[1].t - out[0].t).toBeGreaterThanOrEqual(STALL.stillGapSec * 1000);
    const p = new StallWatcher('plank');
    expect(run(p, 0, 30, 0.5)).toHaveLength(0);
  });
});
