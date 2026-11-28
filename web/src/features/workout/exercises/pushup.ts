import type { FaultId } from '../events';
import { angleAt, angleFromHorizontal, sidePoints, visibleSide, type Pose } from '../pose/geometry';
import { RepCounter } from '../engine/repCounter';
import { PUSHUP } from './config';
import { hipSide } from './plank';
import { scoreRep, type Analyzer, type AnalyzerOutput } from './types';

// Side view, phone on the floor. Rep = elbow angle goes down past `enterBelow`
// and back above `exitAbove` (arms straight). The body line is shoulder-hip-ankle
// (shoulder-hip-knee for knee push-ups in easier mode).
export class PushupAnalyzer implements Analyzer {
  readonly id = 'pushup' as const;
  private counter = new RepCounter({ enterBelow: PUSHUP.enterBelow, exitAbove: PUSHUP.exitAbove });
  private worstBend = 0;
  private worstSide: 'below' | 'above' | 'on' = 'on';
  private easier = false;

  setEasier(on: boolean): void {
    this.easier = on;
  }

  reset(): void {
    this.counter.reset();
    this.worstBend = 0;
    this.worstSide = 'on';
  }

  update(pose: Pose): AnalyzerOutput {
    const side = visibleSide(pose);
    const s = sidePoints(pose, side);
    const p = pose.pts;
    const elbow = p[side === 'left' ? 13 : 14];
    const end = this.easier ? s.knee : s.ankle; // knee push-ups pivot on the knees

    const elbowAngle = angleAt(s.shoulder, elbow, s.wrist);
    const tilt = angleFromHorizontal(s.shoulder, end);
    const inPosition = tilt <= PUSHUP.maxBodyTiltDeg;
    if (!inPosition) {
      return { events: [], liveFaults: [], metricLabel: 'elbow', metricValue: null };
    }

    const bend = 180 - angleAt(s.shoulder, s.hip, end);
    const where = hipSide(s.shoulder, s.hip, end);
    const r = this.counter.update(elbowAngle);

    const live: FaultId[] = [];
    if (this.counter.inRep && bend > this.worstBend) {
      this.worstBend = bend;
      this.worstSide = where;
    }
    if (bend > PUSHUP.sagMaxDeg && where === 'below') live.push('hips_sag');
    if (bend > PUSHUP.pikeMaxDeg && where === 'above') live.push('hips_pike');

    const events: AnalyzerOutput['events'] = [];
    if (r.partial) events.push({ type: 'partial' });
    if (r.completed) {
      const depthGood = this.easier ? PUSHUP.depthGoodEasier : PUSHUP.depthGood;
      const faults: FaultId[] = [];
      if (r.minValue > depthGood) faults.push('shallow');
      if (this.worstSide === 'below' && this.worstBend > PUSHUP.sagMaxDeg) faults.push('hips_sag');
      if (this.worstSide === 'above' && this.worstBend > PUSHUP.pikeMaxDeg) faults.push('hips_pike');
      events.push({
        type: 'rep',
        count: this.counter.count,
        faults,
        score: scoreRep(faults, Math.max(0, r.minValue - depthGood)),
        bottomDeg: r.minValue,
      });
      this.worstBend = 0;
      this.worstSide = 'on';
    }
    return { events, liveFaults: live, metricLabel: 'elbow', metricValue: elbowAngle };
  }
}
