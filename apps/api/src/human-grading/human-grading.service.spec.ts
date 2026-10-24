import { HumanGradingService } from './human-grading.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

/** Records every Prisma call so we can check what the evaluator screen is allowed to read. */
function recordingPrisma(answer: unknown) {
  const queries: unknown[] = [];
  const db = {
    humanGrade: { count: async (args: unknown) => (queries.push(args), 3) },
    answer: {
      findMany: async (args: unknown) => (queries.push(args), []),
      findFirst: async (args: unknown) => (queries.push(args), answer),
    },
  };
  return { db: db as unknown as PrismaService, queries };
}

const completeAnswer = {
  id: 'a1',
  question: { title: 'Q', prompt: 'P', track: 'DSA', keyTerms: ['hash map'] },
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
