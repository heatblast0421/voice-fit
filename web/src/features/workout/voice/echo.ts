// The mic hears the coach's own voice through the speakers. Chrome's
// recogniser can glue that echo onto what the user said ("chalo" + the
// coach's "ruk gaye..."), so we strip any run of 2+ words that matches
// something the coach said in the last few seconds, and keep the rest.

const WINDOW_MS = 9000;

interface Spoken {
  tokens: string[];
  at: number;
}

let recent: Spoken[] = [];

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,!?।:;"'“”‘’()\-–—]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Called by the speaker for every line the coach says. */
export function recordCoachSpeech(text: string, now = performance.now()): void {
  recent = recent.filter((r) => now - r.at < WINDOW_MS);
  recent.push({ tokens: tokenize(text), at: now });
}

function containsRun(hay: string[], needle: string[]): boolean {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/**
 * Remove the coach's echo from a transcript. Returns what the user most likely
 * said (possibly empty).
 */
export function stripEcho(transcript: string, now = performance.now()): string {
  const coach = recent.filter((r) => now - r.at < WINDOW_MS).map((r) => r.tokens);
  const words = tokenize(transcript);
  if (coach.length === 0) return words.join(' ');
  const removed = new Array(words.length).fill(false);
  for (let i = 0; i < words.length; i++) {
    // Longest run starting at i (at least 2 words) that the coach said.
    let best = 0;
    for (let k = 2; i + k <= words.length; k++) {
      const run = words.slice(i, i + k);
      if (coach.some((c) => containsRun(c, run))) best = k;
      else break;
    }
    for (let j = i; j < i + best; j++) removed[j] = true;
  }
  return words.filter((_, i) => !removed[i]).join(' ');
}

export function resetEcho(): void {
  recent = [];
}
