import { gradingStatus, type StatusAnswer } from './grading-status.js';

const K = 'Kriti Subedi';
const S = 'Swapnali Subhash Kudale';
const Y = 'Yixuan Liu';
const AUTHORS = [K, S, Y];
const ans = (over: Partial<StatusAnswer>): StatusAnswer => ({
  participantCode: 'P01',
  questionSlug: 'systems-tcp-vs-udp',
  author: K,
  gradedBy: [],
  hasTermCheck: false,
  ...over,
});

describe('gradingStatus (CT-31)', () => {
  it('gives each answer to the two people who did not write the question', () => {
    const s = gradingStatus([K, S, Y], AUTHORS, [
      ans({ author: K }),
      ans({ participantCode: 'P02', questionSlug: 'ood-polymorphism', author: S, gradedBy: [K] }),
    ]);
    expect(s.todo).toEqual({
      [K]: [],
      [S]: ['P01 systems-tcp-vs-udp'],
      [Y]: ['P01 systems-tcp-vs-udp', 'P02 ood-polymorphism'],
    });
    expect(s.done).toBe(false);
  });

  it('is done only when every answer has two grades and a term check', () => {
    const graded = ans({ gradedBy: [S, Y] });
    expect(gradingStatus([K, S, Y], AUTHORS, [graded]).done).toBe(false);
    const s = gradingStatus([K, S, Y], AUTHORS, [{ ...graded, hasTermCheck: true }]);
    expect(s).toMatchObject({ fullyGraded: 1, missingTermCheck: 0, done: true });
    expect(gradingStatus([K, S, Y], AUTHORS, []).done).toBe(false);
  });

  it('flags evaluator names that match no author, and authors with no account', () => {
    const s = gradingStatus(['Grader One', K, S], AUTHORS, [ans({ author: Y })]);
    expect(s.unknownEvaluators).toEqual(['Grader One']);
    expect(s.authorsWithoutAccount).toEqual([Y]);
  });

  it('flags an answer graded by its own author', () => {
    const s = gradingStatus([K, S, Y], AUTHORS, [ans({ gradedBy: [K, S], hasTermCheck: true })]);
    expect(s.gradedByAuthor).toEqual(['P01 systems-tcp-vs-udp']);
    expect(s.done).toBe(false);
  });

  it('reports an answer that cannot reach two grades', () => {
    const s = gradingStatus([K, S], AUTHORS, [ans({ author: K })]);
    expect(s.problems[0]).toContain('needs 2 more grade(s) but only 1');
    // a question with no author: all three could grade, so it is only flagged, not short
    const noAuthor = gradingStatus([K, S, Y], AUTHORS, [ans({ author: null })]);
    expect(noAuthor.problems).toEqual([
      'P01 systems-tcp-vs-udp: the question has no author, so nobody is excluded',
    ]);
  });
});
