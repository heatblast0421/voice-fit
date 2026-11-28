import { stripEcho } from './echo';

// Always-on listening with the browser's speech recognition (Chrome/Edge;
// needs internet). Restarts itself whenever Chrome stops after silence.
// The coach's own voice is stripped from each result by the echo filter,
// so the user can talk over the coach ("pause" during a count).

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: any) => void) | null;
};

const Ctor: (new () => Recognition) | undefined =
  typeof window !== 'undefined'
    ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)
    : undefined;

export const listeningSupported = !!Ctor;

export type ListenerStatus = 'off' | 'listening' | 'blocked' | 'unsupported' | 'error';

export class Listener {
  private rec: Recognition | null = null;
  private wanted = false;
  private failures = 0;

  constructor(
    private onAlternatives: (alts: string[], raw: string) => void,
    private onStatus: (s: ListenerStatus, detail?: string) => void,
    private lang = 'en-IN',
  ) {}

  /** Switch recognition language (en-IN for English, hi-IN for Hinglish); restarts if running. */
  setLang(lang: string): void {
    if (lang === this.lang) return;
    this.lang = lang;
    if (this.rec) this.rec.abort(); // onend restarts with the new language
  }

  start(): void {
    if (!Ctor) {
      this.onStatus('unsupported');
      return;
    }
    this.wanted = true;
    if (this.rec) return;
    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.onresult = (e: any) => {
      if (!this.wanted) return; // stopped: drop results that arrive after abort()
      this.failures = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res.isFinal) continue;
        const raw = String(res[0]?.transcript ?? '').trim();
        const alts: string[] = [];
        for (let j = 0; j < res.length; j++) {
          const clean = stripEcho(String(res[j].transcript));
          if (clean) alts.push(clean);
        }
        if (alts.length) this.onAlternatives(alts, raw);
      }
    };
    rec.onerror = (e: any) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        this.wanted = false;
        this.onStatus('blocked', e.error);
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        this.failures++;
        this.onStatus('error', e.error);
      }
    };
    rec.onend = () => {
      this.rec = null;
      if (!this.wanted) {
        this.onStatus('off');
        return;
      }
      // Back off a little after repeated errors (e.g. no network), then keep trying.
      const delay = Math.min(5000, 250 * 2 ** Math.min(this.failures, 4));
      setTimeout(() => this.wanted && this.start(), delay);
    };
    this.rec = rec;
    try {
      rec.start();
      this.onStatus('listening');
    } catch {
      this.rec = null;
    }
  }

  stop(): void {
    this.wanted = false;
    this.rec?.abort();
    this.rec = null;
    this.onStatus('off');
  }
}
