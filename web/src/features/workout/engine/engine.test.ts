import { describe, expect, it } from 'vitest';
import { angleAt, angleFromVertical, sidePoints, visibleSide } from '../pose/geometry';
import { RepCounter } from './repCounter';
import { checkFrame, FramingGate } from './framing';
import { SquatAnalyzer } from '../exercises/squat';
import { LungeAnalyzer } from '../exercises/lunge';
import { PlankAnalyzer, hipSide } from '../exercises/plank';
import { JumpingJackAnalyzer } from '../exercises/jumpingJack';
import { EXERCISES } from '../exercises';
import { CueThrottle } from '../coach/cueThrottle';
import { SetRecorder, summaryLines } from '../coach/summary';
import { frontFigure, plankFigure, pushupFigure, sideFigure } from '../test/fakePose';
import { PushupAnalyzer } from '../exercises/pushup';
import type { RepEvent } from '../events';

const P = (x: number, y: number) => ({ x, y, v: 1 });

describe('geometry', () => {
  it('measures a right angle and a straight line', () => {
    expect(angleAt(P(0, 0), P(0, 10), P(10, 10))).toBeCloseTo(90);
    expect(angleAt(P(0, 0), P(0, 10), P(0, 20))).toBeCloseTo(180);
  });
  it('measures lean from vertical', () => {
    expect(angleFromVertical(P(0, 10), P(0, 0))).toBeCloseTo(0);
    expect(angleFromVertical(P(0, 10), P(10, 0))).toBeCloseTo(45);
  });
  it('builds the test figure with the requested knee angle', () => {
    for (const k of [170, 120, 90]) {
      const pose = sideFigure(k);
      const s = sidePoints(pose, visibleSide(pose));
      expect(angleAt(s.hip, s.knee, s.ankle)).toBeCloseTo(k, 0);
    }
  });
});

describe('RepCounter', () => {
  it('counts one rep per dip and ignores wobble between the limits', () => {
    const c = new RepCounter({ enterBelow: 130, exitAbove: 160 });
    const seq = [170, 150, 125, 140, 128, 95, 120, 155, 158, 165, 170, 150, 165];
    const done = seq.map((v) => c.update(v)).filter((r) => r.completed);
    expect(done).toHaveLength(1);
    expect(done[0].minValue).toBe(95);
    expect(c.count).toBe(1);
  });
});

function runSquat(a: SquatAnalyzer | LungeAnalyzer, knees: number[], torso = 10) {
  const reps: RepEvent[] = [];
  knees.forEach((k) => {
    for (const e of a.update(sideFigure(k, torso)).events) if (e.type === 'rep') reps.push(e);
  });
  return reps;
}

describe('SquatAnalyzer', () => {
  const deep = [175, 150, 120, 95, 88, 95, 130, 165, 175];
  const shallow = [175, 150, 125, 115, 112, 125, 165, 175];

  it('counts a deep squat with no faults', () => {
    const reps = runSquat(new SquatAnalyzer(), deep);
    expect(reps).toHaveLength(1);
    expect(reps[0].faults).toEqual([]);
    expect(reps[0].score).toBe(100);
  });
  it('flags a shallow squat but still counts it', () => {
    const reps = runSquat(new SquatAnalyzer(), shallow);
    expect(reps).toHaveLength(1);
    expect(reps[0].faults).toContain('shallow');
  });
  it('accepts the same shallow squat in easier mode', () => {
    const a = new SquatAnalyzer();
    a.setEasier(true);
    expect(runSquat(a, shallow)[0].faults).toEqual([]);
  });
  it('flags a forward torso lean', () => {
    const reps = runSquat(new SquatAnalyzer(), deep, 60);
    expect(reps[0].faults).toContain('torso_lean');
  });
  it('counts three reps in a row', () => {
    expect(runSquat(new SquatAnalyzer(), [...deep, ...deep, ...deep])).toHaveLength(3);
  });
});

describe('LungeAnalyzer', () => {
  it('counts a lunge from the front knee', () => {
    const reps = runSquat(new LungeAnalyzer(), [175, 140, 110, 95, 110, 160, 175]);
    expect(reps).toHaveLength(1);
    expect(reps[0].faults).toEqual([]);
  });
});

describe('PushupAnalyzer', () => {
  const run = (a: PushupAnalyzer, elbows: number[], hipOffset = 0) =>
    elbows.flatMap((e) => a.update(pushupFigure(e, hipOffset)).events).filter((e): e is RepEvent => e.type === 'rep');
  const full = [170, 140, 110, 85, 80, 100, 140, 165];
  const half = [170, 140, 115, 108, 120, 160];

  it('builds the test figure with the requested elbow angle', () => {
    const p = pushupFigure(90);
    expect(angleAt(p.pts[11], p.pts[13], p.pts[15])).toBeCloseTo(90, 0);
  });
  it('counts a full push-up with no faults', () => {
    const reps = run(new PushupAnalyzer(), full);
    expect(reps).toHaveLength(1);
    expect(reps[0].faults).toEqual([]);
  });
  it('flags a half push-up as shallow', () => {
    expect(run(new PushupAnalyzer(), half)[0].faults).toEqual(['shallow']);
  });
  it('flags sagging hips', () => {
    expect(run(new PushupAnalyzer(), full, 70)[0].faults).toContain('hips_sag');
  });
  it('flags piked hips', () => {
    expect(run(new PushupAnalyzer(), full, -80)[0].faults).toContain('hips_pike');
  });
  it('does not count while standing up', () => {
    const a = new PushupAnalyzer();
    for (let i = 0; i < full.length; i++) a.update(sideFigure(175));
    expect(run(a, [])).toHaveLength(0);
  });
});

describe('PlankAnalyzer', () => {
  it('tells sag from pike whichever way the person faces', () => {
    expect(hipSide(P(100, 300), P(300, 340), P(500, 300))).toBe('below');
    expect(hipSide(P(500, 300), P(300, 340), P(100, 300))).toBe('below');
    expect(hipSide(P(100, 300), P(300, 260), P(500, 300))).toBe('above');
  });
  it('counts seconds in a straight plank', () => {
    const a = new PlankAnalyzer();
    let last = 0;
    for (let t = 0; t <= 3100; t += 100) {
      for (const e of a.update(plankFigure(0), t).events) if (e.type === 'hold') last = e.seconds;
    }
    expect(last).toBe(3);
    expect(a.goodSeconds).toBe(3);
  });
  it('flags sagging and piked hips', () => {
    expect(new PlankAnalyzer().update(plankFigure(60), 0).liveFaults).toEqual(['hips_sag']);
    expect(new PlankAnalyzer().update(plankFigure(-60), 0).liveFaults).toEqual(['hips_pike']);
  });
  it('does not count time while standing', () => {
    const a = new PlankAnalyzer();
    for (let t = 0; t <= 2000; t += 100) a.update(plankFigure(0, 80), t);
    expect(a.heldSeconds).toBe(0);
  });
});

describe('JumpingJackAnalyzer', () => {
  it('counts closed -> open -> closed as one rep', () => {
    const a = new JumpingJackAnalyzer();
    const seq = [frontFigure(false, false), frontFigure(true, true), frontFigure(false, false)];
    const reps = seq.flatMap((p) => a.update(p).events);
    expect(reps).toHaveLength(1);
    expect(reps[0].type === 'rep' && reps[0].faults).toEqual([]);
  });
  it('does not count a jump with the arms left down, and says why', () => {
    const a = new JumpingJackAnalyzer();
    const seq = [frontFigure(false, false), frontFigure(true, false), frontFigure(false, false)];
    const outs = seq.map((p) => a.update(p));
    expect(outs.flatMap((o) => o.events)).toHaveLength(0);
    expect(outs[2].liveFaults).toContain('arms_low');
  });
});

describe('framing', () => {
  it('accepts a side view for a side exercise and rejects it for a front one', () => {
    expect(checkFrame(sideFigure(175), EXERCISES.squat.required, 'side')).toBeNull();
    const allVisible = sideFigure(175);
    allVisible.pts.forEach((p) => (p.v = 0.99));
    expect(checkFrame(allVisible, EXERCISES.squat.required, 'front')).toBe('face_camera');
  });
  it('asks a front-facing person to turn sideways for squats', () => {
    expect(checkFrame(frontFigure(false, false), EXERCISES.squat.required, 'side')).toBe('turn_side');
  });
  it('asks to step back when a joint is missing', () => {
    const p = sideFigure(175);
    p.pts[27].v = 0.1;
    p.pts[28].v = 0.1;
    expect(checkFrame(p, EXERCISES.squat.required, 'side')).toBe('step_back');
  });
  it('waits a second before ready and ignores one bad frame', () => {
    const g = new FramingGate();
    expect(g.update(null, 0).ready).toBe(false);
    expect(g.update(null, 1000).ready).toBe(true);
    expect(g.update('step_back', 1100).ready).toBe(true);
    expect(g.update('step_back', 2700).ready).toBe(false);
  });
});

describe('cue throttle', () => {
  it('allows one cue per 3 s and the same cue only every 8 s', () => {
    const t = new CueThrottle();
    expect(t.allow('shallow', 0)).toBe(true);
    expect(t.allow('torso_lean', 1000)).toBe(false);
    expect(t.allow('shallow', 4000)).toBe(false);
    expect(t.allow('torso_lean', 4000)).toBe(true);
    expect(t.allow('shallow', 9000)).toBe(true);
  });
});

describe('set summary', () => {
  it('reports reps, clean reps, the main fault and progress', () => {
    const r = new SetRecorder('squat', false);
    r.addRep({ type: 'rep', count: 1, faults: [], score: 100 });
    r.addRep({ type: 'rep', count: 2, faults: ['shallow'], score: 70 });
    r.addRep({ type: 'rep', count: 3, faults: ['shallow'], score: 80 });
    const s = r.build();
    expect(s.reps).toBe(3);
    expect(s.cleanReps).toBe(1);
    expect(s.avgScore).toBe(83);
    const said = summaryLines(s, { ...s, reps: 2 }).map((l) => l.roman).join(' ');
    expect(said).toContain('3 Squat');
    expect(said).toContain('1 zyada');
    expect(said).toContain('Thoda aur neeche');
  });
});

import { LM } from '../pose/geometry';
import { sideFigure as sf } from '../test/fakePose';

describe('LungeAnalyzer: one leg only', () => {
  const twoLegs = (leftKnee: number, rightKnee: number) => {
    const pose = sf(leftKnee);
    const r = sf(rightKnee).pts;
    pose.pts[LM.rHip] = { ...r[LM.lHip], x: r[LM.lHip].x + 6 };
    pose.pts[LM.rKnee] = { ...r[LM.lKnee], x: r[LM.lKnee].x + 6 };
    pose.pts[LM.rAnkle] = { ...r[LM.lAnkle], x: r[LM.lAnkle].x + 6 };
    return pose;
  };
  const run = (pairs: [number, number][]) => {
    const a = new LungeAnalyzer();
    let reps = 0;
    pairs.forEach(([l, r]) => {
      reps += a.update(twoLegs(l, r)).events.filter((e) => e.type === 'rep').length;
    });
    return reps;
  };
  it('does not count a rep when only one knee bends (leg lifted or shuffled)', () => {
    expect(run([[175, 175], [140, 175], [100, 175], [100, 175], [150, 175], [175, 175]])).toBe(0);
  });
  it('counts a rep when both knees bend', () => {
    expect(run([[175, 175], [140, 150], [95, 105], [95, 105], [150, 160], [175, 175]])).toBe(1);
  });
});
