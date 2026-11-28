import { describe, expect, it } from 'vitest';
import type { SetSummary } from './events';
import { estimateSet, roundKcal } from './coach/calories';
import { toSetDoneEvent } from './setDone';

const mk = (over: Partial<SetSummary> = {}): SetSummary => ({
  exercise: 'squat',
  reps: 12,
  cleanReps: 11,
  avgScore: 88,
  faultCounts: {},
  durationSec: 80,
  activeSec: 70,
  easier: false,
  at: '2026-11-28T00:00:00Z',
  ...over,
});

describe('set-done event for the host', () => {
  it('carries the human name, one set and the rounded calorie range shown on the summary card', () => {
    const s = mk();
    const e = toSetDoneEvent(s, 70)!;
    const est = estimateSet(s, 70);
    expect(e).toEqual({
      exercise: 'squat',
      name: 'Squats',
      reps: 12,
      sets: 1,
      durationSec: 80,
      activeSec: 70,
      kcalLow: roundKcal(est.low),
      kcalHigh: roundKcal(est.high),
    });
    expect(e.kcalHigh).toBeGreaterThanOrEqual(e.kcalLow);
  });

  it('uses the weight it is given: heavier means more calories', () => {
    const light = toSetDoneEvent(mk({ reps: 40, activeSec: 200 }), 50)!;
    const heavy = toSetDoneEvent(mk({ reps: 40, activeSec: 200 }), 100)!;
    expect(heavy.kcalHigh).toBeGreaterThan(light.kcalHigh);
  });

  it('falls back to the default weight for a missing or invalid weight', () => {
    expect(toSetDoneEvent(mk(), null)).toEqual(toSetDoneEvent(mk(), 60));
    expect(toSetDoneEvent(mk(), Number.NaN)).toEqual(toSetDoneEvent(mk(), 60));
  });

  it('plank reports seconds held as reps', () => {
    const e = toSetDoneEvent(mk({ exercise: 'plank', reps: 45, activeSec: 45 }), 70)!;
    expect(e.name).toBe('Plank');
    expect(e.reps).toBe(45);
  });

  it('sends nothing for a set with no reps counted', () => {
    expect(toSetDoneEvent(mk({ reps: 0, cleanReps: 0 }), 70)).toBeNull();
  });
});
