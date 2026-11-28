// One Euro filter: smooths jittery landmarks while staying responsive to fast moves.
// Casiez, Roussel & Vogel, "1€ Filter" (CHI 2012). Our own implementation.

function alpha(cutoffHz: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
}

export class OneEuro {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;

  constructor(
    private minCutoff = 1.5,
    private beta = 1.0,
    private dCutoff = 1.0,
  ) {}

  filter(x: number, tSec: number): number {
    if (this.xPrev === null) {
      this.xPrev = x;
      this.tPrev = tSec;
      return x;
    }
    const dt = Math.max(1e-3, tSec - this.tPrev);
    const dx = (x - this.xPrev) / dt;
    const dxHat = this.dxPrev + alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const xHat = this.xPrev + alpha(cutoff, dt) * (x - this.xPrev);
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = tSec;
    return xHat;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
  }
}

/** Filters every landmark's x and y (normalized 0-1 coordinates). */
export class LandmarkSmoother {
  private fx: OneEuro[] = [];
  private fy: OneEuro[] = [];

  smooth<T extends { x: number; y: number }>(lms: T[], tSec: number): T[] {
    while (this.fx.length < lms.length) {
      this.fx.push(new OneEuro());
      this.fy.push(new OneEuro());
    }
    return lms.map((l, i) => ({ ...l, x: this.fx[i].filter(l.x, tSec), y: this.fy[i].filter(l.y, tSec) }));
  }

  reset(): void {
    this.fx.forEach((f) => f.reset());
    this.fy.forEach((f) => f.reset());
  }
}
