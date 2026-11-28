import { buildProgress, type ProgressRow } from './progress.js';

const row = (over: Partial<ProgressRow>): ProgressRow => ({
  answerId: 'a',
  questionTitle: 'Q',
  track: 'DSA',
  answeredAt: new Date('2026-11-20T10:00:00Z'),
  score: 2,
  maxScore: 4,
  wordsPerMinute: 120.4,
  ...over,
});

describe('my progress', () => {
  it('is empty before the first finished answer', () => {
    expect(buildProgress([], 0)).toEqual({
      answers: [],
      byTrack: [],
      averagePercent: null,
      sessions: 0,
      typicalPace: { min: 110, max: 170 },
    });
  });

  it('puts answers in time order and turns scores into percentages', () => {
    const p = buildProgress(
      [
        row({
          answerId: 'later',
          answeredAt: new Date('2026-11-21T10:00:00Z'),
          score: 9,
          maxScore: 10,
        }),
        row({ answerId: 'first', score: 1, maxScore: 4 }),
      ],
      2,
    );
    expect(p.answers.map((a) => a.answerId)).toEqual(['first', 'later']);
    expect(p.answers.map((a) => a.percent)).toEqual([25, 90]);
    expect(p.averagePercent).toBe(57.5);
    expect(p.sessions).toBe(2);
  });

  it('averages each topic on its own and skips topics with no answers', () => {
    const p = buildProgress(
      [
        row({ track: 'DSA', score: 4, maxScore: 4 }),
        row({ track: 'DSA', score: 2, maxScore: 4 }),
        row({ track: 'OOD', score: 3, maxScore: 6 }),
      ],
      1,
    );
    expect(p.byTrack).toEqual([
      { track: 'DSA', answers: 2, averagePercent: 75 },
      { track: 'OOD', answers: 1, averagePercent: 50 },
    ]);
  });

  it('keeps pace separate and rounds it, and copes with a missing pace', () => {
    const p = buildProgress([row({ wordsPerMinute: 131.6 }), row({ wordsPerMinute: null })], 1);
    expect(p.answers.map((a) => a.wordsPerMinute)).toEqual([132, null]);
    expect(Object.keys(p.answers[0])).not.toContain('delivery');
  });
});
