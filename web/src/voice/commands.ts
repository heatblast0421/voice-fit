import type { Command } from '../events';

// Spoken phrase -> workout Command. Hindi, Hinglish and English; first match wins, so the
// order matters ("resume" before "start", "easier" before "next").
const RULES: [Command, RegExp][] = [
  ['RESUME', /\b(resume|continue|jaari|phir se shuru|dobara shuru|wapas shuru)\b/],
  ['PAUSE', /\b(pause|ruko|rukko|ruk jao|stop|thehro|ek minute)\b/],
  ['EASIER', /\b(easier|easy|aasan|asaan|halka|kam karo|thoda kam)\b/],
  ['REPEAT', /\b(repeat|dobara|phir se|fir se|ek baar aur|samajh nahi)\b/],
  ['SKIP', /\b(skip|chhod|chod do|chhodo|rehne do)\b/],
  ['DONE', /\b(done|finish|khatam|ho gaya|bas|enough|end)\b/],
  ['NEXT', /\b(next|agla|agli|aage|chalo agla)\b/],
  ['START', /\b(start|begin|shuru|chalo|go)\b/],
];

export function toCommand(text: string): Command | null {
  const t = text.toLowerCase();
  for (const [cmd, re] of RULES) if (re.test(t)) return cmd;
  return null;
}
