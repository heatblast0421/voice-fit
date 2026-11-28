import { describe, expect, it } from 'vitest';
import type { SetSummary } from '../events';
import { describe as describeKcal, estimateSet, metFor, roundKcal, sumEstimates } from './calories';

const set = (over: Partial<SetSummary>): SetSummary => ({
  exercise: 'squat',
  reps: 20,
  cleanReps: 20,
  avgScore: 90,
  faultCounts: {},
  durationSec: 120,
  activeSec: 120,
  easier: false,
  at: '2026-11-28T00:00:00Z',
  ...over,
});

describe('metFor (2024 Compendium group values)', () => {
  it('tiers squats by rep rate: 3.0 light, 3.8 moderate, 6.5 vigorous', () => {
    expect(metFor('squat', false, 6)).toBe(3.0);
    expect(metFor('squat', false, 10)).toBe(3.8);
    expect(metFor('squat', false, 20)).toBe(6.5);
  });
  it('uses 7.5 for fast push-ups and a lower tier for knee push-ups', () => {
    expect(metFor('pushup', false, 15)).toBe(7.5);
    expect(metFor('pushup', true, 15)).toBe(3.8);
  });
  it('caps step jacks at 4.8 even when fast', () => {
    expect(metFor('jumping_jack', true, 80)).toBe(4.8);
    expect(metFor('jumping_jack', false, 60)).toBe(7.5);
  });
});

describe('estimateSet', () => {
  it('computes net kcal = (MET - 1) x kg x hours', () => {
    // 20 squats in 2 min = 10 per min -> 3.8 METs -> 2.8 x 70 x (2/60) = 6.53 kcal
    const e = estimateSet(set({}), 70);
    expect(e.met).toBe(3.8);
    expect(e.kcal).toBeCloseTo(6.53, 1);
  });
  it('scales linearly with body weight', () => {
    const a = estimateSet(set({}), 60).kcal;
    const b = estimateSet(set({}), 90).kcal;
    expect(b / a).toBeCloseTo(1.5, 5);
  });
  it('gives a range of about -30% to +40%', () => {
    const e = estimateSet(set({}), 70);
    expect(e.low / e.kcal).toBeCloseTo(0.7, 5);
    expect(e.high / e.kcal).toBeCloseTo(1.4, 5);
    expect(e.wide).toBe(false);
  });
  it('plank uses seconds held, and a short plank is tiny', () => {
    const e = estimateSet(set({ exercise: 'plank', reps: 30, activeSec: undefined, durationSec: 60 }), 70);
    expect(e.met).toBe(2.8);
    expect(e.kcal).toBeCloseTo(1.05, 2);
  });
  it('widens the range and takes the lower value when time- and rep-based methods disagree by 2x', () => {
    // 10 push-ups spread over 500 s (mostly resting): time-based says ~19 kcal, rep-based ~8
    const e = estimateSet(set({ exercise: 'pushup', reps: 10, activeSec: 500 }), 70);
    expect(e.wide).toBe(true);
    expect(e.kcal).toBeCloseTo(0.0117 * 70 * 10, 5); // the lower, rep-based value
    expect(e.low / e.kcal).toBeCloseTo(0.6, 5);
    expect(e.high / e.kcal).toBeCloseTo(1.5, 5);
  });
  it('does not widen when the methods roughly agree', () => {
    expect(estimateSet(set({ exercise: 'pushup', reps: 10, activeSec: 300 }), 70).wide).toBe(false);
  });
  it('is zero for no reps or no weight', () => {
    expect(estimateSet(set({ reps: 0 }), 70).kcal).toBe(0);
    expect(estimateSet(set({}), 0).kcal).toBe(0);
  });
  it('does not crash on old history without activeSec', () => {
    expect(estimateSet(set({ activeSec: undefined }), 70).kcal).toBeGreaterThan(0);
  });
  it('never claims an impossibly fast set: active time has a floor per rep', () => {
    const e = estimateSet(set({ reps: 100, activeSec: 5 }), 70);
    expect(e.kcal).toBeLessThan(25);
  });
});

describe('display', () => {
  it('rounds to 5 (10 from 100) and says "under 5" for tiny values', () => {
    expect(roundKcal(3)).toBe(0);
    expect(roundKcal(37)).toBe(35);
    expect(roundKcal(38)).toBe(40);
    expect(roundKcal(143)).toBe(140);
  });
  it('writes an honest headline, range and note', () => {
    const e = estimateSet(set({ reps: 40, activeSec: 200 }), 70);
    const t = describeKcal(sumEstimates([e, e, e]), 70, false);
    expect(t.headline).toMatch(/^About \d+ kcal$/);
    expect(t.range).toMatch(/^roughly \d+ to \d+$/);
    expect(t.note).toContain('estimated for 70 kg');
    expect(t.note).toContain('30% or more');
  });
  it('says so when the weight is a default', () => {
    expect(describeKcal(sumEstimates([]), 60, true).note).toContain('add your weight');
    expect(describeKcal(sumEstimates([]), 60, true).headline).toBe('Under 5 kcal');
  });
  it('never uses compensation framing', () => {
    const t = describeKcal(sumEstimates([estimateSet(set({}), 70)]), 70, true);
    const all = `${t.headline} ${t.range} ${t.note}`.toLowerCase();
    for (const bad of ['burn off', 'earn', 'deserve', 'cancel', 'treat', 'guilt']) expect(all).not.toContain(bad);
  });
});
