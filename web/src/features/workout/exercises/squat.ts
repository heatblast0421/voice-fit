import type { FaultId } from '../events';
import { angleAt, angleFromVertical, sidePoints, visibleSide, type Pose } from '../pose/geometry';
import { RepCounter } from '../engine/repCounter';
import { SQUAT } from './config';
import { scoreRep, type Analyzer, type AnalyzerOutput } from './types';

// Side view. Rep = knee angle goes down past `enterBelow` and back above `exitAbove`.
export class SquatAnalyzer implements Analyzer {
  readonly id = 'squat' as const;
  private counter = new RepCounter({ enterBelow: SQUAT.enterBelow, exitAbove: SQUAT.exitAbove });
  private maxTorso = 0;
  private easier = false;

  setEasier(on: boolean): void {
    this.easier = on;
  }

  reset(): void {
    this.counter.reset();
    this.maxTorso = 0;
  }

  update(pose: Pose): AnalyzerOutput {
    const s = sidePoints(pose, visibleSide(pose));
    const knee = angleAt(s.hip, s.knee, s.ankle);
    const torso = angleFromVertical(s.hip, s.shoulder);

    const r = this.counter.update(knee);
    const live: FaultId[] = [];
    if (this.counter.inRep) {
      this.maxTorso = Math.max(this.maxTorso, torso);
      if (torso > SQUAT.torsoMaxDeg) live.push('torso_lean');
      // Already rising but never got low enough: say so now, not after the rep.
      const goal = this.easier ? SQUAT.depthGoodEasier : SQUAT.depthGood;
      if (knee > this.counter.deepest + 12 && this.counter.deepest > goal) live.push('shallow');
    }

    const events: AnalyzerOutput['events'] = [];
    if (r.partial) events.push({ type: 'partial' });
    if (r.completed) {
      const depthGood = this.easier ? SQUAT.depthGoodEasier : SQUAT.depthGood;
      const faults: FaultId[] = [];
      if (r.minValue > depthGood) faults.push('shallow');
      if (this.maxTorso > SQUAT.torsoMaxDeg) faults.push('torso_lean');
      events.push({
        type: 'rep',
        count: this.counter.count,
        faults,
        score: scoreRep(faults, Math.max(0, r.minValue - depthGood)),
        bottomDeg: r.minValue,
      });
      this.maxTorso = 0;
    }
    return { events, liveFaults: live, metricLabel: 'knee', metricValue: knee };
  }
}
