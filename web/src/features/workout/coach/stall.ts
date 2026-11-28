import type { ExerciseId } from '../events';
import { line, type Line } from './lines';

// "Moving but not doing the exercise": the rep counter only reacts to complete
// reps, so a user who shuffles a leg or bobs a little gets no feedback at all.
// This watcher turns sustained movement without a counted rep (or a long stand-still)
// into a short, exercise-specific how-to cue. Pure logic, unit-tested.

export const STALL = {
  moveThreshold: 0.15, // fastest joint, in body heights per second, that counts as "moving"
  movingSecBeforeNudge: 4, // a slow lunge rep can take ~3 s, so not less // this much movement with no rep/partial -> first how-to cue
  nudgeGapSec: 7, // then at most one nudge every 7 s
  maxNudges: Infinity, // per set; after that the screen hint carries on silently
  stillSecBeforePrompt: 5, // standing still this long -> a prompt
  stillGapSec: 8, // then another every 8 s while still
  maxStillPrompts: 3, // per pause in movement
};

const HOWTO: Record<ExerciseId, Line[]> = {
  squat: [
    line('Bend both knees and sit back, like sitting on a chair.', 'Dono ghutne modo aur peeche baitho, jaise kursi par baith rahe ho.', 'दोनों घुटने मोड़ो और पीछे बैठो, जैसे कुर्सी पर बैठ रहे हो।'),
    line('Keep both feet flat, then lower your hips together.', 'Dono pair zameen par rakho, phir hips neeche lao.', 'दोनों पैर ज़मीन पर रखो, फिर हिप्स नीचे लाओ।'),
    line('Go lower, until your thighs are nearly flat.', 'Aur neeche jao, jaanghein lagbhag seedhi hone tak.', 'और नीचे जाओ, जाँघें लगभग सीधी होने तक।'),
  ],
  pushup: [
    line('Lower your chest toward the floor, bending both elbows.', 'Dono kohni modo aur chest ko zameen ki taraf lao.', 'दोनों कोहनी मोड़ो और चेस्ट को ज़मीन की तरफ़ लाओ।'),
    line('Keep your body in one straight line, and go lower.', 'Body ek seedhi line mein rakho, aur neeche jao.', 'बॉडी एक सीधी लाइन में रखो, और नीचे जाओ।'),
    line('Bend your elbows to about ninety degrees, then push up.', 'Kohni lagbhag ninety degree tak modo, phir upar push karo.', 'कोहनी लगभग नब्बे डिग्री तक मोड़ो, फिर ऊपर पुश करो।'),
  ],
  lunge: [
    line('Step one foot forward and lower until both knees bend.', 'Ek pair aage rakho aur neeche jao, dono ghutne modte hue.', 'एक पैर आगे रखो और नीचे जाओ, दोनों घुटने मोड़ते हुए।'),
    line('Take a longer step, then drop your back knee toward the floor.', 'Lamba kadam lo, phir peeche wala ghutna zameen ki taraf lao.', 'लंबा कदम लो, फिर पीछे वाला घुटना ज़मीन की तरफ़ लाओ।'),
    line('Lower straight down, both legs bending together.', 'Seedha neeche jao, dono pair saath mein modo.', 'सीधा नीचे जाओ, दोनों पैर साथ में मोड़ो।'),
  ],
  jumping_jack: [
    line('Jump your feet wide and raise both arms overhead.', 'Pair chaude karke jump karo aur dono haath upar uthao.', 'पैर चौड़े करके जंप करो और दोनों हाथ ऊपर उठाओ।'),
    line('Bring your arms all the way up, and feet wide apart.', 'Haath poore upar le jao, aur pair door rakho.', 'हाथ पूरे ऊपर ले जाओ, और पैर दूर रखो।'),
    line('Move both arms and both legs together.', 'Dono haath aur dono pair saath mein chalao.', 'दोनों हाथ और दोनों पैर साथ में चलाओ।'),
  ],
  plank: [
    line('Get onto your forearms and toes, and keep your body straight.', 'Forearms aur toes par aao, aur body seedhi rakho.', 'फ़ोरआर्म्स और टोज़ पर आओ, और बॉडी सीधी रखो।'),
    line('Hold still in a straight line, from head to heels.', 'Sir se edi tak seedhi line mein ruke raho.', 'सिर से एड़ी तक सीधी लाइन में रुके रहो।'),
    line('Lift your hips to line up with your shoulders and heels.', 'Hips ko kandhe aur edi ki line mein uthao.', 'हिप्स को कंधे और एड़ी की लाइन में उठाओ।'),
  ],
};

const STILL: Record<'first' | 'again', Line[]> = {
  // Before the first rep.
  first: [
    line("I'm watching. Whenever you're ready, do your first rep.", 'Main dekh raha hoon. Jab ready ho, pehla rep karo.', 'मैं देख रहा हूँ। जब रेडी हो, पहला रेप करो।'),
    line("Let's go, first rep now.", 'Chalo, pehla rep abhi.', 'चलो, पहला रेप अभी।'),
    line('Take your position and do one rep, nice and slow.', 'Position lo aur ek rep karo, aaram se.', 'पोज़िशन लो और एक रेप करो, आराम से।'),
  ],
  // Stopped in the middle of the set.
  again: [
    line("Keep going, you're doing well.", 'Chalte raho, achha kar rahe ho.', 'चलते रहो, अच्छा कर रहे हो।'),
    line('One more rep, come on.', 'Ek aur rep, chalo.', 'एक और रेप, चलो।'),
    line('Take a breath, then one more rep.', 'Ek saans lo, phir ek aur rep.', 'एक साँस लो, फिर एक और रेप।'),
  ],
};

export interface StallDecision {
  say: Line;
  screen: string;
  rule: string;
}

export class StallWatcher {
  private movingMs = 0;
  private stillMs = 0;
  private lastNudgeAt = -Infinity;
  private nudges = 0;
  private stillPrompts = 0;
  private lastStillAt = -Infinity;
  private started = false;
  private lastTick: number | null = null;

  constructor(private exercise: ExerciseId) {}

  /** A counted rep or partial rep happened: the user is doing the exercise. */
  onProgress(_now: number): void {
    this.movingMs = 0;
    this.stillMs = 0;
    this.lastNudgeAt = -Infinity;
    this.started = true;
    this.stillPrompts = 0;
    this.lastStillAt = -Infinity;
    this.nudges = 0;
  }

  /**
   * Call every frame while the user is framed and the set is running.
   * `motion` is the fastest joint's speed in body heights per second.
   * Planks are held still on purpose, so only the "get into position" prompt applies there.
   */
  tick(now: number, motion: number, inPosition = true): StallDecision | null {
    const dt = this.lastTick === null ? 0 : Math.min(250, now - this.lastTick);
    this.lastTick = now;
    if (!inPosition) return null;
    const moving = motion > STALL.moveThreshold;
    if (moving) {
      this.movingMs += dt;
      this.stillMs = 0;
    } else {
      this.stillMs += dt;
    }

    if (this.exercise !== 'plank' && this.movingMs >= STALL.movingSecBeforeNudge * 1000) {
      if (this.nudges < STALL.maxNudges && now - this.lastNudgeAt >= STALL.nudgeGapSec * 1000) {
        const l = HOWTO[this.exercise][this.nudges % HOWTO[this.exercise].length];
        this.nudges++;
        this.lastNudgeAt = now;
        this.movingMs = 0;
        return { say: l, screen: l.en, rule: 'moving without a counted rep: how-to cue' };
      }
      return null;
    }
    if (
      this.exercise !== 'plank' &&
      this.stillMs >= STALL.stillSecBeforePrompt * 1000 &&
      this.stillPrompts < STALL.maxStillPrompts &&
      now - this.lastStillAt >= STALL.stillGapSec * 1000
    ) {
      const pool = this.started ? STILL.again : STILL.first;
      const l = !this.started && this.stillPrompts === 1 ? HOWTO[this.exercise][0] : pool[this.stillPrompts % pool.length];
      this.stillPrompts++;
      this.lastStillAt = now;
      return { say: l, screen: l.en, rule: 'standing still: prompt' };
    }
    if (this.exercise === 'plank' && !this.started && this.stillPrompts === 0 && this.stillMs >= 8000) {
      this.stillPrompts++;
      const l = HOWTO.plank[0];
      return { say: l, screen: l.en, rule: 'plank not started: how to get into position' };
    }
    return null;
  }

  reset(): void {
    this.movingMs = 0;
    this.stillMs = 0;
    this.lastNudgeAt = -Infinity;
    this.nudges = 0;
    this.stillPrompts = 0;
    this.lastStillAt = -Infinity;
    this.started = false;
    this.lastTick = null;
  }
}
