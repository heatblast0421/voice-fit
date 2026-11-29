import type { FaultId } from '../events';
import { dist, LM, type Pose } from '../pose/geometry';
import { JUMPING_JACK } from './config';
import { scoreRep, type Analyzer, type AnalyzerOutput } from './types';

// Front view. Rep = legs go from closed to open and back to closed, with the arms swinging up.
// A rep only counts when it is a real jack:
// - both feet go out (each ankle moves away from the hip centre), not one leg stepping out;
//   step jacks (easier) are one foot at a time, so there one foot is enough;
// - both hands rise above the shoulders. Above the head is ideal; between shoulders and head
//   still counts but gets the "hands all the way up" cue.
// A rejected attempt is reported as a live fault for a moment, so the coach says why at once
// and the skeleton turns red.
export class JumpingJackAnalyzer implements Analyzer {
  readonly id = 'jumping_jack' as const;
  private open = false;
  private handsAboveHead = false;
  private handsUp = false; // both wrists above the shoulders at some point
  private maxLegs = 0;
  private maxLeft = 0;
  private maxRight = 0;
  private easier = false;
  private rejected: FaultId[] = [];
  private rejectedFrames = 0;
  count = 0;

  setEasier(on: boolean): void {
    this.easier = on;
  }

  reset(): void {
    this.open = false;
    this.handsAboveHead = false;
    this.handsUp = false;
    this.rejected = [];
    this.rejectedFrames = 0;
    this.count = 0;
  }

  update(pose: Pose): AnalyzerOutput {
    const p = pose.pts;
    const shoulderW = dist(p[LM.lShoulder], p[LM.rShoulder]);
    if (shoulderW < 1) return { events: [], liveFaults: [], metricLabel: 'legs', metricValue: null };
    const legs = Math.abs(p[LM.lAnkle].x - p[LM.rAnkle].x) / shoulderW;
    const hipX = (p[LM.lHip].x + p[LM.rHip].x) / 2;
    const left = Math.abs(p[LM.lAnkle].x - hipX) / shoulderW;
    const right = Math.abs(p[LM.rAnkle].x - hipX) / shoulderW;
    const headY = p[LM.nose].y;
    const shoulderY = Math.max(p[LM.lShoulder].y, p[LM.rShoulder].y); // the lower shoulder
    const wristsAboveHead = p[LM.lWrist].y < headY && p[LM.rWrist].y < headY;
    const wristsUp = p[LM.lWrist].y < shoulderY && p[LM.rWrist].y < shoulderY;
    const openAt = this.easier ? JUMPING_JACK.legsOpenRatioEasier : JUMPING_JACK.legsOpenRatio;
    const out = JUMPING_JACK.footOutRatio;

    const events: AnalyzerOutput['events'] = [];
    let live: FaultId[] = [];
    if (!this.open && legs > openAt) {
      this.open = true;
      this.handsAboveHead = wristsAboveHead;
      this.handsUp = wristsUp;
      this.maxLegs = legs;
      this.maxLeft = left;
      this.maxRight = right;
    } else if (this.open) {
      if (wristsAboveHead) this.handsAboveHead = true;
      if (wristsUp) this.handsUp = true;
      this.maxLegs = Math.max(this.maxLegs, legs);
      this.maxLeft = Math.max(this.maxLeft, left);
      this.maxRight = Math.max(this.maxRight, right);
      const bothFeet = Math.min(this.maxLeft, this.maxRight) >= out;
      // Standing with one leg out: say so now, do not wait for the leg to come back.
      if (!this.easier && !bothFeet && legs > openAt) live = ['one_leg'];
      if (legs < JUMPING_JACK.legsClosedRatio) {
        this.open = false;
        const why: FaultId[] = [];
        if (!this.easier && !bothFeet) why.push('one_leg');
        if (!this.handsUp) why.push('arms_low');
        if (why.length) {
          // Not a jack: no count, and keep the reason live for a moment so it is spoken.
          this.rejected = why;
          this.rejectedFrames = JUMPING_JACK.rejectShowFrames;
        } else {
          this.count += 1;
          const faults: FaultId[] = [];
          if (!this.easier && !this.handsAboveHead) faults.push('arms_low');
          if (!this.easier && this.maxLegs < JUMPING_JACK.legsWideRatio) faults.push('legs_narrow');
          events.push({ type: 'rep', count: this.count, faults, score: scoreRep(faults) });
        }
      }
    }
    if (this.rejectedFrames > 0) {
      this.rejectedFrames -= 1;
      if (!live.length) live = this.rejected;
    }
    return { events, liveFaults: live, metricLabel: 'legs', metricValue: Math.round(legs * 100) / 100 };
  }
}
