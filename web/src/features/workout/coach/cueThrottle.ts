import { CUES } from '../exercises/config';

/** Decides whether a correction may be spoken now, so the coach does not nag. */
export class CueThrottle {
  private lastAt = -Infinity;
  private lastCue: string | null = null;
  private lastSameAt = -Infinity;

  allow(cue: string, nowMs: number): boolean {
    if (nowMs - this.lastAt < CUES.minGapMs) return false;
    if (cue === this.lastCue && nowMs - this.lastSameAt < CUES.sameCueGapMs) return false;
    this.lastAt = nowMs;
    this.lastCue = cue;
    this.lastSameAt = nowMs;
    return true;
  }

  reset(): void {
    this.lastAt = -Infinity;
    this.lastCue = null;
    this.lastSameAt = -Infinity;
  }
}
