import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake browser voice: records what is spoken and lets the test end an utterance.
class FakeUtterance {
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  voice = null;
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  constructor(public text: string) {}
}
const spoken: FakeUtterance[] = [];
const synth = {
  speaking: false,
  pending: false,
  getVoices: () => [],
  addEventListener: () => {},
  cancel: vi.fn(),
  speak: (u: FakeUtterance) => spoken.push(u),
};
vi.stubGlobal('window', { speechSynthesis: synth });
vi.stubGlobal('speechSynthesis', synth);
vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);

const { say, stopSpeaking, priorityOf } = await import('./speaker');
const correction = { en: 'Sit a little lower.', roman: 'x', dev: 'x' };
const praise = { en: "That's it!", roman: 'x', dev: 'x' };

describe('speaker priorities', () => {
  beforeEach(() => {
    stopSpeaking();
    spoken.length = 0;
    vi.useFakeTimers();
  });

  it('classifies lines', () => {
    expect(priorityOf(['4'])).toBe(0);
    expect(priorityOf(['4', praise])).toBe(1);
    expect(priorityOf([correction], true)).toBe(2);
    expect(priorityOf(['Your knees only bent to 121 degrees.'], true)).toBe(2); // AI text is a string
    expect(priorityOf(['4'], true)).toBe(0); // a bare count is never a correction, even if loud
  });

  it('a rep count or praise never cuts off a correction', () => {
    say([correction], { interrupt: true, loud: true });
    say(['4'], { interrupt: true });
    say(['5', praise], { interrupt: true });
    expect(spoken.map((u) => u.text)).toEqual(['Sit a little lower.']);
  });

  it('counts resume once the correction has finished', () => {
    say([correction], { interrupt: true, loud: true });
    spoken[0].onend!();
    say(['4'], { interrupt: true });
    expect(spoken.map((u) => u.text)).toEqual(['Sit a little lower.', '4']);
  });

  it('a new correction waits for the current one, then plays', () => {
    say([correction], { interrupt: true, loud: true });
    say(['Keep your chest up.'], { interrupt: true, loud: true });
    expect(spoken).toHaveLength(1);
    spoken[0].onend!();
    vi.advanceTimersByTime(300);
    expect(spoken.map((u) => u.text)).toEqual(['Sit a little lower.', 'Keep your chest up.']);
  });

  it('a correction interrupts a count', () => {
    say(['3'], { interrupt: true });
    say([correction], { interrupt: true, loud: true });
    expect(spoken.map((u) => u.text)).toEqual(['3', 'Sit a little lower.']);
  });
});
