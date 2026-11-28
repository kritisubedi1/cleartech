import { describe, expect, it } from 'vitest';
import { countUpValue } from './count-up.ts';

describe('score count-up', () => {
  it('starts at 0 and always ends on the exact score', () => {
    expect(countUpValue(2.5, 0, 700)).toBe(0);
    expect(countUpValue(2.5, 700, 700)).toBe(2.5);
    expect(countUpValue(7.25, 5000, 700)).toBe(7.25);
  });

  it('only shows half-point steps on the way and never goes past the score', () => {
    for (let ms = 0; ms <= 700; ms += 35) {
      const v = countUpValue(4, ms, 700);
      expect(v * 2).toBe(Math.round(v * 2));
      expect(v).toBeLessThanOrEqual(4);
    }
  });

  it('never goes down', () => {
    let last = 0;
    for (let ms = 0; ms <= 700; ms += 10) {
      const v = countUpValue(10, ms, 700);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });
});
