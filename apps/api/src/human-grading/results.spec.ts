import { summarizeResults, type ResultsInput } from './results.js';

const answer = (over: Partial<ResultsInput>): ResultsInput => ({
  answerId: 'a1',
  participantCode: 'P01',
  track: 'DSA',
  questionSlug: 'q1',
  maxScore: 4,
  ai: { total: 3, criteria: { c1: 1, c2: 1, c3: 1, c4: 0 } },
  humans: [],
  ...over,
});

describe('summarizeResults', () => {
  it('hides AI scores until two people have graded the answer', () => {
    const r = summarizeResults([
      answer({ answerId: 'none' }),
      answer({ answerId: 'one', humans: [{ total: 2, criteria: { c1: 1 } }] }),
    ]);
    expect(r.points).toEqual([]);
    expect(r.counts).toEqual({ completeAnswers: 2, aiGraded: 2, oneHumanGrade: 1, fullyGraded: 0 });
    expect(r.meanAbsDiffPct).toBeNull();
    expect(r.aiHumanExact).toBeNull();
  });

  it('compares the AI with the average of the two graders', () => {
    const r = summarizeResults([
      answer({
        humans: [
          { total: 2, criteria: { c1: 1, c2: 1, c3: 0, c4: 0 } },
          { total: 3, criteria: { c1: 1, c2: 1, c3: 1, c4: 0 } },
        ],
      }),
    ]);
    // AI 3/4 = 75%, graders average 2.5/4 = 62.5%
    expect(r.points[0]).toMatchObject({ aiPct: 75, humanPct: 62.5, humanTotals: [2, 3] });
    expect(r.meanAbsDiffPct).toBe(12.5);
    expect(r.meanBiasPct).toBe(12.5);
    // AI matches grader 1 on 3 of 4 criteria and grader 2 on 4 of 4
    expect(r.aiHumanExact).toBe(0.875);
    // graders agree on 3 of 4 criteria
    expect(r.humanHumanExact).toBe(0.75);
    expect(r.byTrack.find((t) => t.track === 'DSA')).toEqual({ track: 'DSA', n: 1, meanAbsDiffPct: 12.5 });
    expect(r.byTrack.find((t) => t.track === 'OOD')).toEqual({ track: 'OOD', n: 0, meanAbsDiffPct: null });
  });

  it('skips answers that have no AI grade', () => {
    const r = summarizeResults([answer({ ai: null, humans: [{ total: 1, criteria: {} }, { total: 1, criteria: {} }] })]);
    expect(r.counts.aiGraded).toBe(0);
    expect(r.points).toEqual([]);
  });
});
