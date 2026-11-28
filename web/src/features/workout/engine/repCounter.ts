// Counts reps from one angle that goes DOWN at the bottom of the movement
// (e.g. knee angle in a squat). Two separate limits with a gap between them
// (hysteresis) stop small wobbles from counting as extra reps.
// It also spots a "partial" rep: the user came part-way up out of the bottom
// and went down again without finishing, so the coach can say why it did not count.

export interface RepCounterConfig {
  enterBelow: number; // the rep starts when the angle drops below this
  exitAbove: number; // the rep ends (counts) when the angle rises above this
}

export interface RepResult {
  completed: boolean;
  partial: boolean;
  minValue: number; // deepest angle reached during the rep that just ended
}

const PARTIAL_DROP_DEG = 15; // going back down this far from the high point = a new attempt

export class RepCounter {
  private down = false;
  private min = Infinity;
  private peak = -Infinity; // highest angle since leaving the bottom zone
  count = 0;

  constructor(private cfg: RepCounterConfig) {}

  /** Deepest value so far in the current rep (Infinity when not in a rep). */
  get deepest(): number {
    return this.min;
  }

  get inRep(): boolean {
    return this.down;
  }

  update(value: number): RepResult {
    if (!this.down) {
      if (value < this.cfg.enterBelow) {
        this.down = true;
        this.min = value;
        this.peak = -Infinity;
      }
      return { completed: false, partial: false, minValue: this.min };
    }
    this.min = Math.min(this.min, value);
    if (value > this.cfg.exitAbove) {
      this.down = false;
      this.count += 1;
      const minValue = this.min;
      this.min = Infinity;
      return { completed: true, partial: false, minValue };
    }
    if (value > this.cfg.enterBelow) this.peak = Math.max(this.peak, value);
    if (this.peak > -Infinity && value < this.peak - PARTIAL_DROP_DEG) {
      // Came up out of the bottom but turned back before finishing.
      this.peak = -Infinity;
      this.min = value;
      return { completed: false, partial: true, minValue: this.min };
    }
    return { completed: false, partial: false, minValue: this.min };
  }

  reset(): void {
    this.down = false;
    this.min = Infinity;
    this.peak = -Infinity;
    this.count = 0;
  }
}
