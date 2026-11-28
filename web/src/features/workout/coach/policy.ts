import type { ExerciseId, FaultId } from '../events';
import { faultCopy, FAULT_PRIORITY, type FaultCopy } from './faults';
import { line, type Line } from './lines';

// The coaching rulebook as code: decides, rep by rep, whether the coach speaks,
// what it says, and when it steps in. Rules and sources: docs/coaching-rules.md.
// Pure logic (no browser APIs), so every rule is unit-tested.

export const POLICY = {
  minGapMs: 2500, // R2: never speak a cue within 2.5 s of the last one (CMU coach robot, 2026)
  persistWindow: 3, // R1: a form fault on a confident rep gets a cue at once (live mid-rep faults too, see onLive)
  persistCount: 1, // corrections are fast: the first confident rep with a fault gets a cue
  maxFaultsPerSet: Infinity, // R3: no cap: every fault is corrected (user feedback: more corrections, better form)
  repeatCueMs: 5000, // a fault still there gets its cue again every 5 s
  escalateAfterReps: 2, // R5: still there 2 reps after the cue -> explain why
  regressAfterReps: 2, // R6: still there 2 reps after the explanation -> offer the easier version
  praiseEveryReps: 5, // R7: a motivating line after every 5 good reps (corrections always come first)
  partialGapMs: 8000, // "that rep did not count" at most every 8 s
  minConfidence: 0.65, // R8: reps with weaker tracking never trigger a correction
  // R9 fatigue (velocity-based training evidence, adapted to rep time and range):
  fatigueSlowdown: 1.3, // rep takes 30% longer than the user's own early reps (~23% velocity loss)
  fatigueDepthLossDeg: 15, // or depth gets 15 degrees shallower than early reps
  fatigueRepsInRow: 2, // on 2 reps in a row
  // Plank (seconds instead of reps):
  holdPersistSec: 2, // fault held 2 s before the first cue
  holdEscalateSec: 4, // still there 4 s after the cue -> explain
  holdEndSec: 6, // still there 6 s after explaining -> end the hold (good form beats a long hold)
};

export type Tone = 'info' | 'good' | 'fix' | 'warn';

export interface Decision {
  /** Lines to speak now (may be empty). */
  say: (Line | string)[];
  /** Interrupt whatever the coach is saying (counts must stay on the beat). */
  interrupt: boolean;
  /** On-screen cue, if it should change. */
  screen?: { text: string; sub?: string; tone: Tone };
  /** Something the workout screen must do. */
  action?: 'offer_easier' | 'end_set';
  /** Why the policy decided this (for the debug overlay and tests). */
  rule?: string;
  /** The fault this decision is about, and the step: 1 = short cue, 2 = explanation. */
  fault?: FaultId;
  level?: 1 | 2;
}

export interface RepInput {
  count: number;
  faults: FaultId[];
  /** Average tracking confidence of the key joints during this rep (0-1). */
  confidence: number;
  /** Seconds this rep took. */
  durationSec: number;
  /** Bottom angle of the main joint (knee/elbow), lower = deeper; null if not measured. */
  depthDeg: number | null;
}

const PRAISE: Line[] = [
  line('Great form.', 'Badhiya form.', 'बढ़िया फ़ॉर्म।'),
  line('Nice and smooth.', 'Ekdum smooth.', 'एकदम स्मूद।'),
  line('Perfect, keep it up.', 'Perfect, aise hi karte raho.', 'परफ़ेक्ट, ऐसे ही करते रहो।'),
];
const FIXED = line("That's it!", 'Haan, bilkul aise!', 'हाँ, बिल्कुल ऐसे!');
const HOLD_FIXED = line("That's it, hold it there.", 'Haan, bas aise hi hold karo.', 'हाँ, बस ऐसे ही होल्ड करो।');
const OFFER_EASIER = line(
  'This is tough right now, so let us make it easier.',
  'Abhi yeh thoda tough hai, chalo isse aasan karte hain.',
  'अभी ये थोड़ा टफ़ है, चलो इसे आसान करते हैं।',
);
const FATIGUE = line(
  "You're slowing down. Last two reps with good form, then we rest.",
  'Aap slow ho rahe ho. Bas do aur achhe reps, phir rest.',
  'आप स्लो हो रहे हो। बस दो और अच्छे रेप्स, फिर रेस्ट।',
);
const END_HOLD = line(
  "Let's stop here. A short plank with good form beats a long sagging one.",
  'Yahin rukte hain. Achhe form ka chhota plank, lambe galat plank se behtar hai.',
  'यहीं रुकते हैं। अच्छे फ़ॉर्म का छोटा प्लैंक, लंबे ग़लत प्लैंक से बेहतर है।',
);

interface Active {
  fault: FaultId;
  level: 1 | 2 | 3; // 1 = cued, 2 = explained, 3 = easier version offered
  sinceLevel: number; // reps (or seconds for holds) since reaching this level
  saidAt: number; // when its cue was last spoken
}

export class CoachPolicy {
  private history: FaultId[][] = []; // faults of recent confident reps
  private corrected = new Set<FaultId>(); // distinct faults corrected this set
  private active: Active | null = null;
  private lastSpokeAt = -Infinity;
  private lastPartialAt = -Infinity;
  private cleanSincePraise = 0;
  private praiseIdx = 0;
  private early: { dur: number; depth: number | null }[] = [];
  private fatigueRun = 0;
  private fatigueWarned = false;
  private holdFaultSec = 0;
  private holdFault: FaultId | null = null;

  constructor(
    readonly exercise: ExerciseId,
    private easier: boolean,
  ) {}

  setEasier(on: boolean): void {
    this.easier = on;
    // A fresh start for the active correction: the exercise just changed.
    this.active = null;
    this.history = [];
  }

  private copy(f: FaultId): FaultCopy {
    return faultCopy(this.exercise, f);
  }

  private canSpeak(now: number): boolean {
    return now - this.lastSpokeAt >= POLICY.minGapMs;
  }

  /** Faults that pass persistence gating on the recent confident reps. */
  private persistent(): FaultId[] {
    const recent = this.history.slice(-POLICY.persistWindow);
    const latest = this.history[this.history.length - 1] ?? [];
    return FAULT_PRIORITY.filter((f) => {
      if (!latest.includes(f)) return false; // only a fault on the rep just finished
      const n = recent.filter((r) => r.includes(f)).length;
      return this.copy(f).severity === 'safety' ? n >= 1 : n >= POLICY.persistCount;
    });
  }

  onRep(rep: RepInput, now: number): Decision {
    const count = String(rep.count);
    const confident = rep.confidence >= POLICY.minConfidence;

    // Fatigue (R9): compare with this user's own first reps of the set.
    const fatigue = this.checkFatigue(rep);

    if (!confident) {
      // R8: say the count, never correct on shaky tracking.
      return { say: [count], interrupt: true, rule: 'R8 low confidence: count only' };
    }

    this.history.push(rep.faults);
    if (this.history.length > 6) this.history.shift();
    const clean = rep.faults.length === 0;
    if (clean) this.cleanSincePraise++;

    // R4: the fault being worked on is fixed on this rep -> praise immediately.
    if (this.active && !rep.faults.includes(this.active.fault)) {
      this.active = null;
      this.lastSpokeAt = now;
      return {
        say: [count, FIXED],
        interrupt: true,
        screen: { text: "That's it!", tone: 'good' },
        rule: 'R4 praise the corrected rep',
      };
    }

    // R5/R6: the fault being worked on is still there -> escalate step by step.
    if (this.active && rep.faults.includes(this.active.fault)) {
      const a = this.active;
      a.sinceLevel++;
      const c = this.copy(a.fault);
      if (a.level === 1 && a.sinceLevel >= POLICY.escalateAfterReps && this.canSpeak(now)) {
        a.level = 2;
        a.sinceLevel = 0;
        a.saidAt = now;
        this.lastSpokeAt = now;
        return {
          say: [c.why],
          interrupt: true,
          screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' },
          rule: 'R5 fault persists after cue: explain why',
          fault: a.fault,
          level: 2,
        };
      }
      if (a.level === 2 && a.sinceLevel >= POLICY.regressAfterReps && this.canSpeak(now)) {
        a.level = 3;
        a.sinceLevel = 0;
        a.saidAt = now;
        this.lastSpokeAt = now;
        if (!this.easier) {
          return {
            say: [OFFER_EASIER],
            interrupt: true,
            screen: { text: 'Switching to the easier version', sub: c.screenWhy, tone: 'warn' },
            action: 'offer_easier',
            rule: 'R6 fault persists after explanation: regress',
          };
        }
        return {
          say: [c.cue],
          interrupt: true,
          screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' },
          rule: 'R6 already on the easier version: repeat the short cue',
        };
      }
      if (this.canSpeak(now) && now - a.saidAt >= POLICY.repeatCueMs) {
        a.saidAt = now;
        this.lastSpokeAt = now;
        return {
          say: [c.cue],
          interrupt: true,
          screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' },
          rule: 'fault still there: repeat the cue',
        };
      }
      return { say: [count], interrupt: true, screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' }, rule: 'R2/R5 waiting before the next step' };
    }

    // R1/R3: a new fault that persisted on 2 of the last 3 reps.
    const candidates = this.persistent().filter(
      (f) => this.corrected.has(f) || this.corrected.size < POLICY.maxFaultsPerSet,
    );
    if (candidates.length && this.canSpeak(now)) {
      const f = candidates[0];
      const c = this.copy(f);
      this.active = { fault: f, level: 1, sinceLevel: 0, saidAt: now };
      this.corrected.add(f);
      this.lastSpokeAt = now;
      return {
        say: [c.cue], // the correction replaces the count: the count is on screen
        interrupt: true,
        screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' },
        fault: f,
        level: 1,
        rule: `R1 ${f} on ${POLICY.persistCount} of last ${POLICY.persistWindow} reps: short cue`,
      };
    }

    // R9: fatigue warning, once per set.
    if (fatigue && !this.fatigueWarned && this.canSpeak(now)) {
      this.fatigueWarned = true;
      this.lastSpokeAt = now;
      return {
        say: [count, FATIGUE],
        interrupt: true,
        screen: { text: 'Slowing down: two more good reps', tone: 'warn' },
        rule: 'R9 fatigue: reps slowing or getting shallower',
      };
    }

    // R7: praise a clean streak, sparingly.
    if (clean && this.cleanSincePraise >= POLICY.praiseEveryReps && this.canSpeak(now)) {
      this.cleanSincePraise = 0;
      this.lastSpokeAt = now;
      const p = PRAISE[this.praiseIdx++ % PRAISE.length];
      return { say: [count, p], interrupt: true, screen: { text: p.en.replace(/\.$/, ''), tone: 'good' }, rule: 'R7 praise streak' };
    }

    return {
      say: [count],
      interrupt: true,
      screen: clean
        ? { text: 'Good rep', tone: 'good' }
        : { text: this.copy(FAULT_PRIORITY.find((f) => rep.faults.includes(f)) ?? rep.faults[0]).screen, tone: 'fix' },
      rule: 'count only',
    };
  }

  /**
   * A fault is visible RIGHT NOW, in the middle of a rep (the caller waits ~0.5 s so a wobble
   * does not trigger it). Speaks the short cue at once instead of waiting for the rep to end.
   */
  onLive(faults: FaultId[], now: number): Decision {
    const none: Decision = { say: [], interrupt: false };
    if (this.active || !this.canSpeak(now)) return none;
    const f = FAULT_PRIORITY.find(
      (x) => faults.includes(x) && (this.corrected.has(x) || this.corrected.size < POLICY.maxFaultsPerSet),
    );
    if (!f) return none;
    const c = this.copy(f);
    this.active = { fault: f, level: 1, sinceLevel: 0, saidAt: now };
    this.corrected.add(f);
    this.lastSpokeAt = now;
    return {
      say: [c.cue],
      interrupt: true,
      screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' },
      fault: f,
      level: 1,
      rule: `R1 live: ${f} seen mid-rep, cue now`,
    };
  }

  /** The user came part-way up and went back down: tell them why it did not count. */
  onPartial(now: number): Decision {
    if (now - this.lastPartialAt < POLICY.partialGapMs || !this.canSpeak(now)) return { say: [], interrupt: false };
    this.lastPartialAt = now;
    this.lastSpokeAt = now;
    const c = this.copy('no_lockout');
    return {
      say: [c.cue],
      interrupt: true,
      screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' },
      rule: 'partial rep: explain why it did not count',
    };
  }

  /** Plank: called once per second while in position. */
  onHoldSecond(seconds: number, faults: FaultId[], now: number): Decision {
    const f = FAULT_PRIORITY.find((x) => faults.includes(x)) ?? null;
    if (f && f === this.holdFault) this.holdFaultSec++;
    else {
      // Fault fixed while being corrected -> praise once.
      if (this.active && !f && this.canSpeak(now)) {
        this.active = null;
        this.holdFault = null;
        this.holdFaultSec = 0;
        this.lastSpokeAt = now;
        return { say: [HOLD_FIXED], interrupt: true, screen: { text: "That's it, hold it there", tone: 'good' }, rule: 'R4 hold fixed' };
      }
      this.holdFault = f;
      this.holdFaultSec = f ? 1 : 0;
    }

    if (f && this.active?.fault === f) {
      const a = this.active;
      a.sinceLevel++;
      const c = this.copy(f);
      if (a.level === 1 && a.sinceLevel >= POLICY.holdEscalateSec && this.canSpeak(now)) {
        a.level = 2;
        a.sinceLevel = 0;
        a.saidAt = now;
        this.lastSpokeAt = now;
        return { say: [c.why], interrupt: true, screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' }, rule: 'R5 hold: explain' };
      }
      if (a.level === 2 && a.sinceLevel >= POLICY.holdEndSec) {
        a.level = 3;
        this.lastSpokeAt = now;
        return {
          say: [END_HOLD],
          interrupt: true,
          screen: { text: 'Hold ended: form broke down', sub: c.screenWhy, tone: 'warn' },
          action: 'end_set',
          rule: 'R6 hold: end when form keeps breaking',
        };
      }
      if (this.canSpeak(now) && now - a.saidAt >= POLICY.repeatCueMs) {
        a.saidAt = now;
        this.lastSpokeAt = now;
        return { say: [c.cue], interrupt: true, screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' }, rule: 'hold fault still there: repeat' };
      }
      return { say: [], interrupt: false };
    }

    if (f && this.holdFaultSec >= POLICY.holdPersistSec && this.canSpeak(now)) {
      const c = this.copy(f);
      this.active = { fault: f, level: 1, sinceLevel: 0, saidAt: now };
      this.corrected.add(f);
      this.lastSpokeAt = now;
      return { say: [c.cue], interrupt: true, screen: { text: c.screen, sub: c.screenWhy, tone: 'fix' }, rule: 'R1 hold fault for 2 s' };
    }

    if (!f && seconds > 0 && seconds % 10 === 0 && this.canSpeak(now)) {
      this.lastSpokeAt = now;
      return { say: [`${seconds} seconds`], interrupt: false, screen: { text: `${seconds} seconds`, tone: 'good' }, rule: 'hold milestone' };
    }
    return { say: [], interrupt: false };
  }

  private checkFatigue(rep: RepInput): boolean {
    if (this.early.length < 3) {
      this.early.push({ dur: rep.durationSec, depth: rep.depthDeg });
      return false;
    }
    const base = [...this.early.map((e) => e.dur)].sort((a, b) => a - b)[1]; // median of 3
    const depths = this.early.map((e) => e.depth).filter((d): d is number => d !== null);
    const baseDepth = depths.length ? [...depths].sort((a, b) => a - b)[Math.floor(depths.length / 2)] : null;
    const slow = rep.durationSec > base * POLICY.fatigueSlowdown;
    const shallower = baseDepth !== null && rep.depthDeg !== null && rep.depthDeg - baseDepth > POLICY.fatigueDepthLossDeg;
    this.fatigueRun = slow || shallower ? this.fatigueRun + 1 : 0;
    return this.fatigueRun >= POLICY.fatigueRepsInRow;
  }
}
