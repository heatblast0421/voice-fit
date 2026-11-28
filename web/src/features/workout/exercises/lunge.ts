import type { FaultId } from '../events';
import { angleAt, angleFromVertical, LM, mid, type Pose } from '../pose/geometry';
import { RepCounter } from '../engine/repCounter';
import { FRAMING, LUNGE } from './config';
import { scoreRep, type Analyzer, type AnalyzerOutput } from './types';

// Side view. A real lunge bends BOTH knees, so the rep is driven by the straighter
// of the two knees: lifting or shuffling one leg bends only one knee and never counts.
// Depth is judged on the front (more bent) knee. Thresholds are our own first guess: tune them.
export class LungeAnalyzer implements Analyzer {
  readonly id = 'lunge' as const;
  private counter = new RepCounter({ enterBelow: LUNGE.enterBelow, exitAbove: LUNGE.exitAbove });
  private maxTorso = 0;
  private minFront = Infinity;
  private easier = false;

  setEasier(on: boolean): void {
    this.easier = on;
  }

  reset(): void {
    this.counter.reset();
    this.maxTorso = 0;
    this.minFront = Infinity;
  }

  update(pose: Pose): AnalyzerOutput {
    const p = pose.pts;
    const knees: number[] = [];
    const ok = (...i: number[]) => i.every((k) => p[k].v >= FRAMING.minVisibility);
    if (ok(LM.lHip, LM.lKnee, LM.lAnkle)) knees.push(angleAt(p[LM.lHip], p[LM.lKnee], p[LM.lAnkle]));
    if (ok(LM.rHip, LM.rKnee, LM.rAnkle)) knees.push(angleAt(p[LM.rHip], p[LM.rKnee], p[LM.rAnkle]));
    if (knees.length === 0) return { events: [], liveFaults: [], metricLabel: 'knee', metricValue: null };

    const front = Math.min(...knees);
    const knee = Math.max(...knees); // both knees must bend for a rep to start
    const torso = angleFromVertical(mid(p[LM.lHip], p[LM.rHip]), mid(p[LM.lShoulder], p[LM.rShoulder]));

    const r = this.counter.update(knee);
    const live: FaultId[] = [];
    const depthGood = this.easier ? LUNGE.depthGoodEasier : LUNGE.depthGood;
    if (this.counter.inRep) {
      this.minFront = Math.min(this.minFront, front);
      this.maxTorso = Math.max(this.maxTorso, torso);
      if (torso > LUNGE.torsoMaxDeg) live.push('torso_lean');
      // Already coming back up but never got low enough: say so now, not after the rep.
      if (knee > this.counter.deepest + 12 && this.minFront > depthGood) live.push('shallow');
    }

    const events: AnalyzerOutput['events'] = [];
    if (r.partial) events.push({ type: 'partial' });
    if (r.completed) {
      const faults: FaultId[] = [];
      if (this.minFront > depthGood) faults.push('shallow');
      if (this.maxTorso > LUNGE.torsoMaxDeg) faults.push('torso_lean');
      events.push({
        type: 'rep',
        count: this.counter.count,
        faults,
        score: scoreRep(faults, Math.max(0, this.minFront - depthGood)),
        bottomDeg: this.minFront,
      });
      this.maxTorso = 0;
      this.minFront = Infinity;
    }
    return { events, liveFaults: live, metricLabel: 'knee', metricValue: knee };
  }
}
