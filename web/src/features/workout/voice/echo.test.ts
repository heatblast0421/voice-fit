import { beforeEach, describe, expect, it } from 'vitest';
import { recordCoachSpeech, resetEcho, stripEcho } from './echo';
import { parseUtterance } from './commands';

describe('stripEcho', () => {
  beforeEach(() => resetEcho());

  it('keeps the user command when the coach echo is glued on (bug seen in testing)', () => {
    recordCoachSpeech('थोड़ा पीछे जाओ, पूरा बॉडी दिखना चाहिए।', 0);
    const heard = 'चलो फिर से शुरू थोड़ा पीछे जाओ पूरा बॉडी दिखना चाहिए';
    const left = stripEcho(heard, 1000);
    expect(left).toBe('चलो फिर से शुरू');
    expect(parseUtterance(left).command).toBe('START');
  });

  it('drops a pure echo of the pause line, so the coach cannot pause itself', () => {
    recordCoachSpeech('Paused. Say resume when you are ready.', 0);
    const left = stripEcho('paused say resume when you are ready', 800);
    expect(left).toBe('');
    expect(parseUtterance(left).command).toBeNull();
  });

  it('keeps single command words even right after the coach spoke', () => {
    recordCoachSpeech('Go a little lower.', 0);
    expect(stripEcho('pause', 500)).toBe('pause');
  });

  it('forgets coach lines after a few seconds', () => {
    recordCoachSpeech('Next up squats', 0);
    expect(stripEcho('next up squats', 20000)).toBe('next up squats');
  });
});
