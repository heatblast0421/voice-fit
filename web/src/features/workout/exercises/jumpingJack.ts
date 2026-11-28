import type { FaultId } from '../events';
import { dist, LM, type Pose } from '../pose/geometry';
import { JUMPING_JACK } from './config';
import { scoreRep, type Analyzer, type AnalyzerOutput } from './types';

// Front view. Rep = legs go from closed to open and back to closed.
// While open we check the hands went above the head. Our own rule: tune it.
export class JumpingJackAnalyzer implements Analyzer {
  readonly id = 'jumping_jack' as const;
  private open = false;
  private handsAboveHead = false;
  private maxLegs = 0;
  private easier = false;
  count = 0;

  setEasier(on: boolean): void {
    this.easier = on;
  }

  reset(): void {
    this.open = false;
    this.handsAboveHead = false;
    this.count = 0;
  }

  update(pose: Pose): AnalyzerOutput {
    const p = pose.pts;
    const shoulderW = dist(p[LM.lShoulder], p[LM.rShoulder]);
    if (shoulderW < 1) return { events: [], liveFaults: [], metricLabel: 'legs', metricValue: null };
    const legs = Math.abs(p[LM.lAnkle].x - p[LM.rAnkle].x) / shoulderW;
    const headY = p[LM.nose].y;
    const wristsAboveHead = p[LM.lWrist].y < headY && p[LM.rWrist].y < headY;
    const openAt = this.easier ? JUMPING_JACK.legsOpenRatioEasier : JUMPING_JACK.legsOpenRatio;

    const events: AnalyzerOutput['events'] = [];
    if (!this.open && legs > openAt) {
      this.open = true;
      this.handsAboveHead = wristsAboveHead;
      this.maxLegs = legs;
    } else if (this.open) {
      if (wristsAboveHead) this.handsAboveHead = true;
      this.maxLegs = Math.max(this.maxLegs, legs);
      if (legs < JUMPING_JACK.legsClosedRatio) {
        this.open = false;
        this.count += 1;
        const faults: FaultId[] = [];
        if (!this.easier && !this.handsAboveHead) faults.push('arms_low');
        if (!this.easier && this.maxLegs < JUMPING_JACK.legsWideRatio) faults.push('legs_narrow');
        events.push({ type: 'rep', count: this.count, faults, score: scoreRep(faults) });
      }
    }
    return { events, liveFaults: [], metricLabel: 'legs', metricValue: Math.round(legs * 100) / 100 };
  }
}
