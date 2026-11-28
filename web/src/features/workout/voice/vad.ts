// Small energy-based voice activity detector plus WAV encoding, so we can cut
// each spoken phrase out of the mic stream and send it to Sarvam. Pure logic,
// no browser APIs, so it is unit-tested.

export interface VadConfig {
  minSpeechMs: number; // loudness must last this long to count as speech
  endSilenceMs: number; // this much quiet ends the phrase
  maxPhraseMs: number; // cut very long phrases
  minLevel: number; // absolute floor for "loud" (RMS, 0-1)
  noiseFactor: number; // speech must be this many times louder than the noise floor
}

export const VAD_DEFAULTS: VadConfig = {
  minSpeechMs: 150,
  endSilenceMs: 700,
  maxPhraseMs: 6000,
  minLevel: 0.015,
  noiseFactor: 3,
};

export type VadEvent = 'start' | 'end' | null;

/** Feed it one RMS level per audio block; it says when a phrase starts and ends. */
export class Vad {
  private noise = 0.005;
  private loudMs = 0;
  private quietMs = 0;
  private phraseMs = 0;
  speaking = false;

  constructor(private cfg: VadConfig = VAD_DEFAULTS) {}

  update(rms: number, blockMs: number): VadEvent {
    const threshold = Math.max(this.cfg.minLevel, this.noise * this.cfg.noiseFactor);
    const loud = rms > threshold;
    if (!this.speaking) {
      // Track the background noise level while nobody is talking.
      if (!loud) this.noise = this.noise * 0.95 + rms * 0.05;
      this.loudMs = loud ? this.loudMs + blockMs : 0;
      if (this.loudMs >= this.cfg.minSpeechMs) {
        this.speaking = true;
        this.quietMs = 0;
        this.phraseMs = this.loudMs;
        return 'start';
      }
      return null;
    }
    this.phraseMs += blockMs;
    this.quietMs = loud ? 0 : this.quietMs + blockMs;
    if (this.quietMs >= this.cfg.endSilenceMs || this.phraseMs >= this.cfg.maxPhraseMs) {
      this.speaking = false;
      this.loudMs = 0;
      return 'end';
    }
    return null;
  }

  reset(): void {
    this.speaking = false;
    this.loudMs = 0;
    this.quietMs = 0;
    this.phraseMs = 0;
  }
}

export function rms(samples: Float32Array): number {
  let s = 0;
  for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
  return Math.sqrt(s / Math.max(1, samples.length));
}

/** Simple averaging downsampler (e.g. 48000 -> 16000 Hz). */
export function downsample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (toRate >= fromRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

/** 16-bit mono PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true); // PCM chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // byte rate
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Uint8Array(buf);
}
