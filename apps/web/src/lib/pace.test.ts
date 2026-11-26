import { describe, expect, it } from 'vitest';
import { barPosition, paceVerdict } from './pace.ts';

describe('pace gauge', () => {
  it('matches the delivery rules at the edges of the range', () => {
    expect(paceVerdict(109.9, 110, 170)).toBe('slower than typical');
    expect(paceVerdict(110, 110, 170)).toBe('within the typical range');
    expect(paceVerdict(170, 110, 170)).toBe('within the typical range');
    expect(paceVerdict(170.1, 110, 170)).toBe('faster than typical');
  });

  it('keeps very slow and very fast answers on the bar', () => {
    expect(barPosition(0)).toBe('0%');
    expect(barPosition(125)).toBe('50%');
    expect(barPosition(400)).toBe('100%');
    expect(barPosition(-5)).toBe('0%');
  });
});
