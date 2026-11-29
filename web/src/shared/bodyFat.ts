// Body fat % said or typed anywhere in the chat ("my body fat is 17%", "bf 17", or just "17%" right after the
// coach asked for it). Returns the number, or null when the sentence is not giving one.
const PCT = String.raw`(\d{1,2}(?:\.\d)?)\s*(?:%|percent|प्रतिशत|परसेंट)?`;
const WORD = String.raw`(?:body\s*fat|bodyfat|\bbf\b|fat\s*(?:percentage|percent|%)|बॉडी\s*फैट|बॉडीफैट|फैट)`;
const AFTER_WORD = new RegExp(`${WORD}\\D{0,25}?${PCT}`, 'i');
const BEFORE_WORD = new RegExp(`${PCT}\\s*${WORD}`, 'i');
const BARE = /^\s*(?:it'?s |it is |about |around |approx\.? |lagbhag )?(\d{1,2}(?:\.\d)?)\s*(?:%|percent|प्रतिशत|परसेंट)\s*\.?\s*$/i;
const ASKED = /body\s*fat|bodyfat|\bbf\b|बॉडी\s*फैट/i;

export function bodyFatOf(text: string, lastCoachText = ''): number | null {
  if (text.includes('?')) return null; // a question, not a statement
  const m = AFTER_WORD.exec(text) ?? BEFORE_WORD.exec(text) ?? (ASKED.test(lastCoachText) ? BARE.exec(text) : null);
  const n = m ? Number(m[1]) : NaN;
  return n >= 3 && n <= 60 ? n : null;
}
