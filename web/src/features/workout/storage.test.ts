import { describe, expect, it } from 'vitest';
import { parseWeightInput } from './storage';

describe('parseWeightInput', () => {
  it('keeps a half-typed number instead of wiping it', () => {
    expect(parseWeightInput('7')).toEqual({ kind: 'partial' });
    expect(parseWeightInput('7').kind).not.toBe('empty');
  });
  it('accepts a real weight, including decimals', () => {
    expect(parseWeightInput('72')).toEqual({ kind: 'valid', kg: 72 });
    expect(parseWeightInput('65.5')).toEqual({ kind: 'valid', kg: 65.5 });
  });
  it('treats an empty box as "not set"', () => {
    expect(parseWeightInput('')).toEqual({ kind: 'empty' });
    expect(parseWeightInput('   ')).toEqual({ kind: 'empty' });
  });
  it('rejects out-of-range and non-numbers without saving', () => {
    expect(parseWeightInput('25')).toEqual({ kind: 'partial' });
    expect(parseWeightInput('250')).toEqual({ kind: 'partial' });
    expect(parseWeightInput('abc')).toEqual({ kind: 'partial' });
  });
  it('typing 72 one key at a time ends at 72', () => {
    const steps = ['7', '72'].map(parseWeightInput);
    expect(steps[0].kind).toBe('partial');
    expect(steps[1]).toEqual({ kind: 'valid', kg: 72 });
  });
});
