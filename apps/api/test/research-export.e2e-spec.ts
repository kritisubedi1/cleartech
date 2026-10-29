// Research export (CT-32). Makes one graded answer and checks what ends up in the csv.
// Needs the same database setup as the other e2e tests.
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { toCsv } from '../src/human-grading/export-csv.js';
import {
  answerRows,
  criterionScoreRows,
  findPersonalData,
} from '../src/human-grading/research-export.js';
import { createParticipant } from '../src/participants/participant-codes.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

describe('research export', () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env().DATABASE_URL }),
  });
  const db = prisma as unknown as PrismaService;
  const userIds: string[] = [];
  let answerId = '';
  let code = '';

  beforeAll(async () => {
    const { id } = await createParticipant(db);
    userIds.push(id);
    code = (await prisma.user.findUniqueOrThrow({ where: { id } })).participantCode!;
    const graders = await Promise.all(
      ['a', 'b'].map((n) =>
        prisma.user.create({
          data: {
            role: 'GRADER',
            displayName: `Export Test ${n}`,
            email: `e2e-export-${n}-${id}@mun.ca`,
          },
        }),
      ),
    );
    userIds.push(...graders.map((g) => g.id));

    const question = await prisma.question.findFirstOrThrow({
      include: { rubrics: { include: { criteria: true } } },
    });
    const rubric = question.rubrics[0];
    const session = await prisma.interviewSession.create({
      data: { userId: id, track: question.track },
    });
    const answer = await prisma.answer.create({
      data: {
        sessionId: session.id,
        questionId: question.id,
        rubricId: rubric.id,
        status: 'COMPLETE',
        audioPath: null,
      },
    });
    answerId = answer.id;
    await prisma.transcript.create({
      data: { answerId, text: 'my name is secret person', words: [] },
    });
    await prisma.contentGrade.create({
      data: {
        answerId,
        rubricId: rubric.id,
        model: 'fake',
        promptVersion: 'v1',
        totalScore: 1,
        maxScore: rubric.maxScore,
        rawResponse: {},
        latencyMs: 1,
        scores: {
          create: rubric.criteria.map((c) => ({
            criterionId: c.id,
            pointsAwarded: 0.5,
            justification: 'quoted the student',
          })),
        },
      },
    });
    for (const g of graders) {
      await prisma.humanGrade.create({
        data: {
          answerId,
          graderId: g.id,
          rubricId: rubric.id,
          totalScore: 2,
          notes: 'Kriti said this was fine',
          scores: {
            create: rubric.criteria.map((c) => ({
              criterionId: c.id,
              pointsAwarded: 1,
              comment: 'see notes',
            })),
          },
        },
      });
    }
    await prisma.deliveryMetrics.create({
      data: {
        answerId,
        rulesVersion: 'v1',
        wordCount: 50,
        speakingTimeMs: 20000,
        wordsPerMinute: 150,
        fillerCount: 2,
        fillerPerMinute: 6,
        pauseCount: 1,
        longPauseCount: 0,
        meanPauseMs: 400,
        observations: [],
      },
    });
    await prisma.transcriptTermAudit.create({
      data: { answerId, expectedTerms: ['hash map', 'O(1)'], missedTerms: ['O(1)'] },
    });
  });

  afterAll(async () => {
    // delete the participant first, otherwise the graders can't be deleted
    for (const id of userIds) await prisma.user.delete({ where: { id } });
    await prisma.$disconnect();
  });

  it('has one row per answer with totals, delivery and term check', async () => {
    const row = (await answerRows(db)).find((r) => r.answer_id === answerId);
    expect(row).toMatchObject({
      participant: code,
      ai_total: 1,
      human_grades: 2,
      human_1_total: 2,
      human_2_total: 2,
      wpm: 150,
      filler_count: 2,
      terms_checked: 'yes',
      terms_expected: 2,
      terms_missed: 1,
      missed_terms: 'O(1)',
    });
  });

  it('has AI and both human scores for every criterion', async () => {
    const rows = (await criterionScoreRows(db)).filter((r) => r.answer_id === answerId);
    const raters = new Set(rows.map((r) => r.rater));
    expect(raters.size).toBe(3);
    expect(raters.has('ai')).toBe(true);
    // graders should show as grader_n, not ids
    for (const r of raters) expect(r).toMatch(/^(ai|grader_\d+)$/);
  });

  it('has no transcript, notes, emails or audio', async () => {
    const answers = toCsv((await answerRows(db)).filter((r) => r.answer_id === answerId));
    const scores = toCsv((await criterionScoreRows(db)).filter((r) => r.answer_id === answerId));
    for (const csv of [answers, scores]) {
      expect(findPersonalData(csv)).toEqual([]);
      expect(csv).not.toMatch(
        /secret person|Kriti|see notes|quoted the student|Export Test|@mun\.ca/,
      );
    }
  });
});
