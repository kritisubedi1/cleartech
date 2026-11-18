import { describe, expect, it } from 'vitest';
import { dailyCounts, gradeSplit, latest, statusCounts } from './console.js';

describe('admin console helpers', () => {
  it('counts answers per day for the last two weeks, oldest first', () => {
    const now = new Date('2026-11-13T15:00:00Z');
    const out = dailyCounts(
      [
        new Date('2026-11-13T01:00:00Z'),
        new Date('2026-11-13T09:00:00Z'),
        new Date('2026-11-10T12:00:00Z'),
        new Date('2026-10-01T12:00:00Z'), // too old, ignored
      ],
      now,
    );
    expect(out).toHaveLength(14);
    expect(out[0].day).toBe('2026-10-31');
    expect(out[13]).toEqual({ day: '2026-11-13', answers: 2 });
    expect(out.find((d) => d.day === '2026-11-10')?.answers).toBe(1);
    expect(out.reduce((s, d) => s + d.answers, 0)).toBe(3);
  });

  it('fills every answer status, with zero for missing ones', () => {
    const out = statusCounts([
      { status: 'COMPLETE', count: 5 },
      { status: 'FAILED', count: 1 },
    ]);
    expect(out).toEqual({
      UPLOADED: 0,
      TRANSCRIBING: 0,
      TRANSCRIBED: 0,
      SCORING: 0,
      COMPLETE: 5,
      FAILED: 1,
    });
  });

  it('splits finished answers by number of human grades', () => {
    expect(gradeSplit([0, 0, 1, 2, 3])).toEqual({
      completeAnswers: 5,
      noGrades: 2,
      oneGrade: 1,
      twoGrades: 2,
    });
  });

  it('finds the latest date and ignores empty ones', () => {
    const a = new Date('2026-11-01');
    const b = new Date('2026-11-05');
    expect(latest([a, null, b, undefined])).toBe(b);
    expect(latest([])).toBeNull();
  });
});
