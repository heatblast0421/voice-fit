import { describe, expect, it } from 'vitest';
import { parseAlternatives, parseLanguageSwitch, parseSymptom, parseUtterance, parseWeight } from './commands';

describe('parseUtterance', () => {
  it.each([
    ['squat shuru karo', 'START', 'squat'],
    ['स्क्वाट शुरू करो', 'START', 'squat'],
    ['plank start', 'START', 'plank'],
    ['jumping jacks chalo', 'START', 'jumping_jack'],
    ['agla', 'NEXT', null],
    ['अगला', 'NEXT', null],
    ['ruko', 'PAUSE', null],
    ['रुको', 'PAUSE', null],
    ['thoda aasan karo', 'EASIER', null],
    ['बस खत्म', 'DONE', null],
    ['lunge', null, 'lunge'],
    ['menu', 'MENU', null],
    ['go back', 'MENU', null],
    ['main menu please', 'MENU', null],
    ['wapas', 'MENU', null],
    ['मेन्यू', 'MENU', null],
  ])('"%s" -> %s / %s', (text, command, exercise) => {
    expect(parseUtterance(text)).toEqual({ command, exercise });
  });

  it('prefers stopping over starting', () => {
    expect(parseUtterance('ruko chalo').command).toBe('PAUSE');
  });

  it('does not match words inside other words', () => {
    expect(parseUtterance('basically restart').command).toBeNull();
  });

  it.each([
    ['speak hinglish', 'hi'],
    ['hinglish mein bolo', 'hi'],
    ['speak hindi', 'hi'],
    ['hindi mein bolo', 'hi'],
    ['हिंदी में बोलो', 'hi'],
    ['switch to english', 'en'],
    ['english mein bolo', 'en'],
    ['hindi', null],
    ['start squats', null],
  ])('language switch "%s" -> %s', (text, lang) => {
    expect(parseLanguageSwitch(text)).toBe(lang);
  });

  it.each([
    ['I have chest pain', 'red_flag'],
    ['seene mein dard ho raha hai', 'red_flag'],
    ['मुझे चक्कर आ रहा है', 'red_flag'],
    ["I'm feeling dizzy", 'red_flag'],
    ["I can't breathe", 'red_flag'],
    ['my knee hurts', 'pain'],
    ['ghutne mein dard hai', 'pain'],
    ['start squats', null],
    ['painting', null],
  ])('symptom "%s" -> %s', (text, kind) => {
    expect(parseSymptom(text)).toBe(kind);
  });

  it('uses a later alternative when the first one has no command', () => {
    expect(parseAlternatives(['agra', 'agla']).command).toBe('NEXT');
  });
});

describe('phrases with apostrophes', () => {
  it("matches \"let's go\" and \"that's it\"", () => {
    expect(parseUtterance("let's go").command).toBe('START');
    expect(parseUtterance("that's it").command).toBe('DONE');
  });
});

describe('coach lines never trigger the safety stop on echo', () => {
  it('no coach line contains a symptom phrase, except the red-flag warning itself', async () => {
    const { LINES } = await import('../coach/lines');
    for (const [key, l] of Object.entries(LINES)) {
      if (key === 'redFlag') continue;
      for (const text of [l.en, l.roman, l.dev]) expect(parseSymptom(text), `${key}: ${text}`).toBeNull();
    }
  });
});

describe('parseWeight', () => {
  it.each([
    ['my weight is 72', 72],
    ['weight 72 kg', 72],
    ['i weigh 80 kilos', 80],
    ['mera wajan 65 hai', 65],
    ['main 58 kilo ka hoon', 58],
    ['मेरा वज़न 70 है', 70],
    ['start 10 minute workout', null],
    ['45 minute weight training workout', null],
    ['weight 12', null],
    ['weight 500', null],
  ])('"%s" -> %s', (text, kg) => {
    expect(parseWeight(text)).toBe(kg);
  });
});
