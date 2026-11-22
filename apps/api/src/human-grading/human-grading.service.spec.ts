import { HumanGradingService, isAuthor } from './human-grading.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

/** Records every Prisma call so we can check what the evaluator screen is allowed to read. */
function recordingPrisma(answer: unknown, graderName: string | null = 'Kriti Subedi') {
  const queries: unknown[] = [];
  const created: unknown[] = [];
  const db = {
    user: { findUnique: async () => ({ displayName: graderName }) },
    humanGrade: {
      count: async (args: unknown) => (queries.push(args), 3),
      create: async (args: unknown) => (created.push(args), { id: 'g1', totalScore: 1 }),
    },
    transcriptTermAudit: { upsert: async (args: unknown) => (created.push(args), {}) },
    answer: {
      findMany: async (args: unknown) => (queries.push(args), []),
      findFirst: async (args: unknown) => (queries.push(args), answer),
    },
  };
  return { db: db as unknown as PrismaService, queries, created };
}

const completeAnswer = {
  id: 'a1',
  question: { title: 'Q', prompt: 'P', track: 'DSA', keyTerms: ['hash map'], author: 'Yixuan Liu' },
  session: { user: { participantCode: 'P07' } },
  transcript: { text: 'um a hash map' },
  termAudit: null,
  humanGrades: [],
  rubric: { version: 1, maxScore: 2, referenceAnswer: 'ref', criteria: [] },
};

describe('HumanGradingService blinding', () => {
  it('never asks the database for the AI score or other evaluators’ scores', async () => {
    const { db, queries } = recordingPrisma(completeAnswer);
    const svc = new HumanGradingService(db);
    await svc.queue('grader-1');
    await svc.answer('grader-1', 'a1');

    const json = JSON.stringify(queries);
    expect(json).not.toContain('contentGrade');
    expect(json).not.toContain('totalScore');
    expect(json).not.toContain('pointsAwarded');
    // humanGrades is only ever used to filter by THIS evaluator
    expect(json).toContain('"humanGrades":{"none":{"graderId":"grader-1"}}');
    expect(json).toContain('"humanGrades":{"where":{"graderId":"grader-1"},"select":{"id":true}}');
  });

  it('shows participant codes only, plus progress', async () => {
    const { db } = recordingPrisma(completeAnswer);
    const res = await new HumanGradingService(db).answer('grader-1', 'a1');
    expect(res.participantCode).toBe('P07');
    expect(Object.keys(res)).not.toContain('content');
    const q = await new HumanGradingService(db).queue('grader-1');
    expect(q).toEqual({ graded: 3, remaining: 0, items: [] });
  });

  it('refuses an answer this evaluator has already graded', async () => {
    const { db } = recordingPrisma({ ...completeAnswer, humanGrades: [{ id: 'g1' }] });
    await expect(new HumanGradingService(db).answer('grader-1', 'a1')).rejects.toMatchObject({
      code: 'ALREADY_GRADED',
    });
  });
});

describe('graders never grade their own questions (CT-31)', () => {
  const ownAnswer = { ...completeAnswer, question: { ...completeAnswer.question, author: 'Kriti Subedi' } };
  const forGrading = {
    rubricId: 'r1',
    question: { author: 'Kriti Subedi' },
    rubric: { criteria: [{ id: 'c1', key: 'k', points: 1 }] },
  };

  it('leaves the evaluator’s own questions out of the queue, but keeps questions with no author', async () => {
    const { db, queries } = recordingPrisma(completeAnswer);
    await new HumanGradingService(db).queue('grader-1');
    expect(JSON.stringify(queries)).toContain(
      '"question":{"OR":[{"author":null},{"NOT":{"author":{"equals":"Kriti Subedi","mode":"insensitive"}}}]}',
    );
  });

  it('does not filter the queue when the evaluator has no name', async () => {
    const { db, queries } = recordingPrisma(completeAnswer, null);
    await new HumanGradingService(db).queue('grader-1');
    expect(JSON.stringify(queries)).not.toContain('author');
  });

  it('refuses to open, grade or term-check an answer to the evaluator’s own question', async () => {
    const svc = (a: unknown) => new HumanGradingService(recordingPrisma(a).db);
    await expect(svc(ownAnswer).answer('grader-1', 'a1')).rejects.toMatchObject({ code: 'OWN_QUESTION' });
    await expect(
      svc(forGrading).grade('grader-1', 'a1', { scores: [{ criterionKey: 'k', pointsAwarded: 1 }] }),
    ).rejects.toMatchObject({ code: 'OWN_QUESTION' });
    await expect(
      svc({ question: { keyTerms: [], author: 'kriti subedi ' } }).termAudit('grader-1', 'a1', { missedTerms: [] }),
    ).rejects.toMatchObject({ code: 'OWN_QUESTION' });
  });

  it('lets the other team members grade it, and does not send the author to the screen', async () => {
    const { db, created } = recordingPrisma(forGrading, 'Swapnali Subhash Kudale');
    await new HumanGradingService(db).grade('grader-2', 'a1', { scores: [{ criterionKey: 'k', pointsAwarded: 1 }] });
    expect(created).toHaveLength(1);
    const res = await new HumanGradingService(recordingPrisma(ownAnswer, 'Yixuan Liu').db).answer('grader-3', 'a1');
    expect(res.question).not.toHaveProperty('author');
  });

  it('matches names ignoring case and outer spaces, never on empty names', () => {
    expect(isAuthor('Kriti Subedi', ' kriti subedi')).toBe(true);
    expect(isAuthor('Kriti Subedi', 'Kriti')).toBe(false);
    expect(isAuthor(null, '')).toBe(false);
    expect(isAuthor('', '')).toBe(false);
  });
});
