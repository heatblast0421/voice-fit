import { describe, expect, it } from 'vitest';
import { FailureCounter } from './failures';

describe('FailureCounter', () => {
  it('trips after the limit of failures in a row', () => {
    const c = new FailureCounter(2);
    expect(c.fail()).toBe(false);
    expect(c.fail()).toBe(true);
    expect(c.tripped).toBe(true);
  });
  it('a success in between resets the count', () => {
    const c = new FailureCounter(2);
    c.fail();
    c.ok();
    expect(c.fail()).toBe(false);
    expect(c.tripped).toBe(false);
  });
});
