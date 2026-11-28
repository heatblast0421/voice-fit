import { describe, expect, it } from 'vitest';
import type { FaultId } from '../events';
import { CoachPolicy, POLICY, type RepInput } from './policy';

const rep = (count: number, faults: FaultId[] = [], extra: Partial<RepInput> = {}): RepInput => ({
  count,
  faults,
  confidence: 0.9,
  durationSec: 2,
  depthDeg: 90,
  ...extra,
});
const said = (d: { say: unknown[] }) => d.say.map((p) => (typeof p === 'string' ? p : (p as { en: string }).en)).join(' ');
// Reps 4 s apart, so the 3 s speaking gap never blocks unless a test wants it.
const T = (i: number) => i * 4000;

describe('CoachPolicy', () => {
  it('R1: corrects at once, on the first confident rep with a fault', () => {
    const p = new CoachPolicy('squat', false);
    const d = p.onRep(rep(1, ['shallow']), T(1));
    expect(said(d)).toBe('Sit a little lower.');
    expect(d.screen?.tone).toBe('fix');
    expect(d.fault).toBe('shallow');
    expect(d.level).toBe(1);
  });

  it('onLive: a fault seen mid-rep gets the short cue immediately, once', () => {
    const p = new CoachPolicy('squat', false);
    const d = p.onLive(['torso_lean'], 1000);
    expect(said(d)).toMatch(/chest/i);
    expect(d.level).toBe(1);
    expect(said(p.onLive(['torso_lean'], 1500))).toBe(''); // already being corrected
  });

  it('R8: ignores reps with weak tracking for corrections but still counts them', () => {
    const p = new CoachPolicy('squat', false);
    const d = p.onRep(rep(1, ['shallow'], { confidence: 0.4 }), T(1));
    expect(said(d)).toBe('1');
  });

  it('R4: praises the first rep after a correction that fixes it', () => {
    const p = new CoachPolicy('pushup', false);
    p.onRep(rep(1, ['hips_sag']), T(1)); // cue
    expect(said(p.onRep(rep(2), T(2)))).toBe("2 That's it!");
  });

  it('R5 then R6: explains why, then offers the easier version', () => {
    const p = new CoachPolicy('pushup', false);
    expect(said(p.onRep(rep(1, ['hips_sag']), T(1)))).toContain('Squeeze your glutes');
    p.onRep(rep(2, ['hips_sag']), T(2));
    const explain = p.onRep(rep(3, ['hips_sag']), T(3));
    expect(said(explain)).toContain('lower back takes over');
    expect(explain.level).toBe(2);
    p.onRep(rep(4, ['hips_sag']), T(4));
    const regress = p.onRep(rep(5, ['hips_sag']), T(5));
    expect(regress.action).toBe('offer_easier');
  });

  it('R2: never speaks a correction within the gap of the last one', () => {
    const p = new CoachPolicy('squat', false);
    const cue = p.onRep(rep(1, ['shallow']), 1000);
    expect(said(cue)).toContain('Sit a little lower');
    p.onRep(rep(2, ['shallow']), 1500);
    const tooSoon = p.onRep(rep(3, ['shallow']), 2000); // would escalate, but too soon after the cue
    expect(said(tooSoon)).toBe('3');
    const later = p.onRep(rep(4, ['shallow']), 1000 + POLICY.minGapMs);
    expect(said(later)).toContain('full range');
  });

  it('R1: picks the root cause first when two faults appear together', () => {
    const p = new CoachPolicy('pushup', false);
    const d = p.onRep(rep(1, ['shallow', 'hips_sag']), T(1));
    expect(said(d)).toContain('glutes');
  });

  it('R3: no cap, a third different fault is corrected too', () => {
    const p = new CoachPolicy('squat', false);
    // fault 1: shallow, fixed
    p.onRep(rep(1, ['shallow']), T(1));
    p.onRep(rep(2), T(2));
    // fault 2: torso_lean, fixed
    p.onRep(rep(3, ['torso_lean']), T(3));
    p.onRep(rep(4), T(4));
    // fault 3: no_lockout, still voiced
    expect(said(p.onRep(rep(5, ['no_lockout']), T(5)))).toContain('Stand all the way up');
  });

  it('a fault that stays gets its cue again after 5 s, and the screen stays red', () => {
    const p = new CoachPolicy('squat', false);
    p.onRep(rep(1, ['shallow']), 0); // cue
    const quiet = p.onRep(rep(2, ['shallow']), 1000);
    expect(said(quiet)).toBe('2');
    expect(quiet.screen?.tone).toBe('fix');
    p.onRep(rep(3, ['shallow']), 6000); // explanation step
    expect(said(p.onRep(rep(4, ['shallow']), 11500))).toContain('Sit a little lower');
  });

  it('R7: praises a clean streak, but not every rep', () => {
    const p = new CoachPolicy('squat', false);
    const out = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => said(p.onRep(rep(i), T(i))));
    const praised = out.filter((s) => s.length > 2);
    expect(praised.length).toBe(2); // reps 5 and 10
  });

  it('R9: warns once when reps slow down 30%+ on 2 reps in a row', () => {
    const p = new CoachPolicy('squat', false);
    [1, 2, 3, 4].forEach((i) => p.onRep(rep(i), T(i)));
    expect(said(p.onRep(rep(5, [], { durationSec: 2.8 }), T(5)))).not.toContain('slowing down'); // one slow rep is not enough
    expect(said(p.onRep(rep(6, [], { durationSec: 2.9 }), T(6)))).toContain('slowing down');
    expect(said(p.onRep(rep(7, [], { durationSec: 3 }), T(7)))).not.toContain('slowing down');
  });

  it('partial rep: tells the user why it did not count, at most every 8 s', () => {
    const p = new CoachPolicy('pushup', false);
    expect(said(p.onPartial(0))).toContain('Push the floor all the way away');
    expect(p.onPartial(4000).say).toEqual([]);
    expect(said(p.onPartial(9000))).toContain('Push the floor');
  });

  it('plank: cues after 2 s, explains after 4 more, ends the hold after 6 more', () => {
    const p = new CoachPolicy('plank', false);
    const out = Array.from({ length: 16 }, (_, i) => p.onHoldSecond(i + 1, ['hips_sag'], (i + 1) * 1000));
    const cueAt = out.findIndex((d) => said(d).includes('Squeeze your glutes'));
    const explainAt = out.findIndex((d) => said(d).includes('lower back instead of your abs'));
    const endAt = out.findIndex((d) => d.action === 'end_set');
    expect(cueAt).toBe(1);
    expect(explainAt).toBe(cueAt + POLICY.holdEscalateSec);
    expect(endAt).toBe(explainAt + POLICY.holdEndSec);
  });

  it('plank: praises when the fault is fixed', () => {
    const p = new CoachPolicy('plank', false);
    p.onHoldSecond(1, ['hips_sag'], 1000);
    p.onHoldSecond(2, ['hips_sag'], 2000); // cue
    expect(said(p.onHoldSecond(3, [], 6000))).toContain('hold it there');
  });
});
