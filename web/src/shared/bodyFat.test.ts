import { describe, expect, it } from 'vitest';
import { bodyFatOf } from './bodyFat';

describe('bodyFatOf', () => {
  it('reads a stated body fat', () => {
    expect(bodyFatOf('my body fat is 17%')).toBe(17);
    expect(bodyFatOf('body fat 18.5 percent')).toBe(18.5);
    expect(bodyFatOf('bf 15')).toBe(15);
    expect(bodyFatOf('17% body fat')).toBe(17);
    expect(bodyFatOf('मेरा बॉडी फैट 20 प्रतिशत है')).toBe(20);
  });
  it('takes a bare percentage only right after the coach asked', () => {
    expect(bodyFatOf('17%')).toBeNull();
    expect(bodyFatOf('17%', 'Tell me your body fat % and I will work it out.')).toBe(17);
    expect(bodyFatOf('17', 'Tell me your body fat % and I will work it out.')).toBeNull();
  });
  it('ignores questions, other numbers and silly values', () => {
    expect(bodyFatOf('what is my fat free mass index?')).toBeNull();
    expect(bodyFatOf('is 17% body fat good?')).toBeNull();
    expect(bodyFatOf('body fat 90%')).toBeNull();
    expect(bodyFatOf('2 roti and dal')).toBeNull();
  });
});
