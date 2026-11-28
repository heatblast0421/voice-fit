import { describe, expect, it } from 'vitest';
import { downsample, encodeWav, rms, Vad } from './vad';

describe('Vad', () => {
  it('ignores a short click and catches a real phrase', () => {
    const v = new Vad();
    const events: string[] = [];
    const feed = (level: number, ms: number) => {
      for (let t = 0; t < ms; t += 50) {
        const e = v.update(level, 50);
        if (e) events.push(e);
      }
    };
    feed(0.002, 1000); // background noise
    feed(0.2, 50); // click
    feed(0.002, 500);
    expect(events).toEqual([]);
    feed(0.1, 600); // "agla"
    feed(0.002, 800); // silence ends it
    expect(events).toEqual(['start', 'end']);
  });

  it('cuts a phrase that runs too long, then starts the next one', () => {
    const v = new Vad();
    const events: string[] = [];
    for (let t = 0; t < 7000; t += 50) {
      const e = v.update(0.1, 50);
      if (e) events.push(e);
    }
    expect(events).toEqual(['start', 'end', 'start']);
  });
});

describe('audio helpers', () => {
  it('measures loudness', () => {
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
  });
  it('downsamples 48 kHz to 16 kHz', () => {
    expect(downsample(new Float32Array(4800), 48000, 16000).length).toBe(1600);
  });
  it('writes a valid WAV header', () => {
    const wav = encodeWav(new Float32Array(160), 16000);
    expect(wav.length).toBe(44 + 320);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(new DataView(wav.buffer).getUint32(24, true)).toBe(16000);
  });
});
