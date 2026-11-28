import type { FaultId } from '../events';
import { angleAt, angleFromHorizontal, sidePoints, visibleSide, type Point, type Pose } from '../pose/geometry';
import { PLANK } from './config';
import type { Analyzer, AnalyzerOutput } from './types';

/** Is the hip below (sag) or above (pike) the straight shoulder-ankle line? */
export function hipSide(shoulder: Point, hip: Point, ankle: Point): 'below' | 'above' | 'on' {
  // Cross product sign tells which side of the line the hip is on, whichever
  // way the person faces. Normalise so that "below" means larger y (down).
  const cross = (ankle.x - shoulder.x) * (hip.y - shoulder.y) - (ankle.y - shoulder.y) * (hip.x - shoulder.x);
  if (Math.abs(cross) < 1e-6) return 'on';
  const facingRight = ankle.x > shoulder.x;
  const below = facingRight ? cross > 0 : cross < 0;
  return below ? 'below' : 'above';
}

// Side view, on the floor. Counts seconds held in a straight plank.
export class PlankAnalyzer implements Analyzer {
  readonly id = 'plank' as const;
  private heldMs = 0;
  private goodMs = 0;
  private lastT: number | null = null;
  private lastWhole = 0;
  private easier = false;

  get heldSeconds(): number {
    return Math.floor(this.heldMs / 1000);
  }

  get goodSeconds(): number {
    return Math.floor(this.goodMs / 1000);
  }

  get targetSec(): number {
    return this.easier ? PLANK.targetSecEasier : PLANK.targetSec;
  }

  setEasier(on: boolean): void {
    this.easier = on;
  }

  reset(): void {
    this.heldMs = 0;
    this.goodMs = 0;
    this.lastT = null;
    this.lastWhole = 0;
  }

  update(pose: Pose, tMs: number): AnalyzerOutput {
    const s = sidePoints(pose, visibleSide(pose));
    const tilt = angleFromHorizontal(s.shoulder, s.ankle);
    const bend = 180 - angleAt(s.shoulder, s.hip, s.ankle);
    const dt = this.lastT === null ? 0 : Math.min(200, tMs - this.lastT);
    this.lastT = tMs;

    const inPosition = tilt <= PLANK.maxBodyTiltDeg;
    const faults: FaultId[] = [];
    if (inPosition && bend > (this.easier ? PLANK.bendMaxDegEasier : PLANK.bendMaxDeg)) {
      faults.push(hipSide(s.shoulder, s.hip, s.ankle) === 'below' ? 'hips_sag' : 'hips_pike');
    }

    const events: AnalyzerOutput['events'] = [];
    if (inPosition) {
      this.heldMs += dt;
      if (faults.length === 0) this.goodMs += dt;
      const whole = this.heldSeconds;
      if (whole > this.lastWhole) {
        this.lastWhole = whole;
        events.push({ type: 'hold', seconds: whole, faults });
      }
    }
    return { events, liveFaults: faults, metricLabel: 'bend', metricValue: inPosition ? bend : null };
  }
}
