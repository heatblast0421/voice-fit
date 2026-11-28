import type { ExerciseId, FaultId, RepEvent, SetSummary } from '../events';
import { line, type Line } from './lines';
import { faultCopy } from './faults';
import { EXERCISES } from '../exercises';

/** Collects rep events during a set and builds the summary at the end. */
export class SetRecorder {
  private reps: RepEvent[] = [];
  private startedAt = Date.now();
  holdSeconds = 0;
  goodHoldSeconds = 0;
  activeSec = 0; // measured time in position (reps exercises)

  constructor(
    readonly exercise: ExerciseId,
    readonly easier: boolean,
  ) {}

  addRep(r: RepEvent): void {
    this.reps.push(r);
  }

  get repCount(): number {
    return this.reps.length;
  }

  build(): SetSummary {
    const isHold = EXERCISES[this.exercise].kind === 'hold';
    const faultCounts: Partial<Record<FaultId, number>> = {};
    for (const r of this.reps) for (const f of r.faults) faultCounts[f] = (faultCounts[f] ?? 0) + 1;
    const reps = isHold ? this.holdSeconds : this.reps.length;
    const cleanReps = isHold ? this.goodHoldSeconds : this.reps.filter((r) => r.faults.length === 0).length;
    const avgScore = isHold
      ? this.holdSeconds
        ? Math.round((100 * this.goodHoldSeconds) / this.holdSeconds)
        : 0
      : this.reps.length
        ? Math.round(this.reps.reduce((a, r) => a + r.score, 0) / this.reps.length)
        : 0;
    return {
      exercise: this.exercise,
      reps,
      cleanReps,
      avgScore,
      faultCounts,
      durationSec: Math.round((Date.now() - this.startedAt) / 1000),
      activeSec: isHold ? this.holdSeconds : Math.round(this.activeSec * 10) / 10,
      easier: this.easier,
      at: new Date().toISOString(),
    };
  }
}

export function topFault(s: SetSummary): FaultId | null {
  let best: FaultId | null = null;
  let n = 0;
  for (const [f, c] of Object.entries(s.faultCounts) as [FaultId, number][]) {
    if (c > n) {
      best = f;
      n = c;
    }
  }
  return best;
}

/** What the coach says at the end of a set (offline template; the AI coach can add to it). */
export function summaryLines(s: SetSummary, previous: SetSummary | null): Line[] {
  const info = EXERCISES[s.exercise];
  const isHold = info.kind === 'hold';
  const lines: Line[] = [];
  if (s.reps === 0) {
    lines.push(
      line(
        "I didn't count any reps that time. Check that your whole body is in view.",
        'Koi rep count nahi hua. Camera setup check karo.',
        'कोई रेप काउंट नहीं हुआ। कैमरा सेटअप चेक करो।',
      ),
    );
    return lines;
  }
  const what = isHold ? `${s.reps} seconds` : `${s.reps} ${info.name.toLowerCase()}`;
  const whatHi = isHold ? `${s.reps} second` : `${s.reps} ${info.name}`;
  lines.push(line(`Well done! ${what}.`, `Shabaash! ${whatHi}.`, `शाबाश! ${whatHi}।`));
  if (previous && previous.reps > 0) {
    const diff = s.reps - previous.reps;
    if (diff > 0)
      lines.push(
        line(
          `That's ${diff} more than last time.`,
          `Pichhli baar se ${diff} zyada.`,
          `पिछली बार से ${diff} ज़्यादा।`,
        ),
      );
    else lines.push(line(`Last time you did ${previous.reps}.`, `Pichhli baar ${previous.reps} the.`, `पिछली बार ${previous.reps} थे।`));
  }
  const f = topFault(s);
  if (f) {
    lines.push(line('One thing to work on:', 'Agli baar dhyan rakho:', 'अगली बार ध्यान रखो:'));
    lines.push(faultCopy(s.exercise, f).cue);
  } else {
    lines.push(line('Your form was spot on.', 'Form ekdum sahi tha.', 'फ़ॉर्म एकदम सही था।'));
  }
  return lines;
}
