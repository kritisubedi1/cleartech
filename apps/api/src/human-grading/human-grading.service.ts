import { Injectable } from '@nestjs/common';
import type {
  GraderAnswer,
  GraderQueueResponse,
  HumanGradeRequest,
  HumanGradeResponse,
  TermAuditRequest,
  TermAuditResponse,
} from '@cleartech/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Blinded human grading (CT-19).
 *
 * Every query here selects fields explicitly, and none of them touch `contentGrade`
 * (the AI score) or other evaluators' `humanGrades`. The grader id always comes from
 * the login session, so an evaluator can only ever grade as themselves.
 */
@Injectable()
export class HumanGradingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Finished answers this evaluator has not graded yet, oldest first, plus progress. */
  async queue(graderId: string): Promise<GraderQueueResponse> {
    const [graded, answers] = await Promise.all([
      this.prisma.humanGrade.count({ where: { graderId } }),
      this.prisma.answer.findMany({
        where: { status: 'COMPLETE', humanGrades: { none: { graderId } } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          createdAt: true,
          question: { select: { title: true, track: true } },
          session: { select: { user: { select: { participantCode: true } } } },
        },
      }),
    ]);
    return {
      graded,
      remaining: answers.length,
      items: answers.map((a) => ({
        answerId: a.id,
        participantCode: a.session.user.participantCode ?? '—',
        questionTitle: a.question.title,
        track: a.question.track,
        submittedAt: a.createdAt.toISOString(),
      })),
    };
  }

  /** One answer to grade: question, transcript, rubric and reference answer. No scores. */
  async answer(graderId: string, answerId: string): Promise<GraderAnswer> {
    const a = await this.prisma.answer.findFirst({
      where: { id: answerId, status: 'COMPLETE' },
      select: {
        id: true,
        question: { select: { title: true, prompt: true, track: true, keyTerms: true } },
        session: { select: { user: { select: { participantCode: true } } } },
        transcript: { select: { text: true } },
        termAudit: { select: { missedTerms: true, notes: true } },
        humanGrades: { where: { graderId }, select: { id: true } },
        rubric: {
          select: {
            version: true,
            maxScore: true,
            referenceAnswer: true,
            criteria: {
              orderBy: { sortOrder: 'asc' },
              select: {
                key: true,
                description: true,
                points: true,
                acceptablePhrasings: true,
                commonMisconceptions: true,
              },
            },
          },
        },
      },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    if (a.humanGrades.length) throw alreadyGraded();
    return {
      answerId: a.id,
      participantCode: a.session.user.participantCode ?? '—',
      question: a.question,
      transcript: a.transcript?.text ?? '',
      rubric: a.rubric,
      termAudit: a.termAudit,
    };
  }

  async grade(graderId: string, answerId: string, body: HumanGradeRequest): Promise<HumanGradeResponse> {
    const answer = await this.prisma.answer.findFirst({
      where: { id: answerId, status: 'COMPLETE' },
      select: {
        rubricId: true,
        rubric: { select: { criteria: { select: { id: true, key: true, points: true } } } },
      },
    });
    if (!answer) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');

    const byKey = new Map(answer.rubric.criteria.map((c) => [c.key, c]));
    const problems = body.scores.flatMap((s, i) => {
      const c = byKey.get(s.criterionKey);
      if (!c) return [{ path: `scores.${i}.criterionKey`, message: `Unknown criterion ${s.criterionKey}` }];
      if (s.pointsAwarded > c.points)
        return [{ path: `scores.${i}.pointsAwarded`, message: `${s.criterionKey} allows at most ${c.points} points` }];
      return [];
    });
    const seen = new Set<string>();
    body.scores.forEach((s, i) => {
      if (seen.has(s.criterionKey))
        problems.push({ path: `scores.${i}.criterionKey`, message: `${s.criterionKey} is scored twice` });
      seen.add(s.criterionKey);
    });
    for (const key of byKey.keys())
      if (!seen.has(key)) problems.push({ path: 'scores', message: `Missing a score for ${key}` });
    if (problems.length)
      throw new ApiException(400, 'RUBRIC_MISMATCH', "The scores do not match this answer's rubric", problems);

    try {
      return await this.prisma.humanGrade.create({
        data: {
          answerId,
          graderId,
          rubricId: answer.rubricId,
          notes: body.notes || null,
          totalScore: body.scores.reduce((sum, s) => sum + s.pointsAwarded, 0),
          scores: {
            create: body.scores.map((s) => ({
              criterionId: byKey.get(s.criterionKey)!.id,
              pointsAwarded: s.pointsAwarded,
              comment: s.comment || null,
            })),
          },
        },
        select: { id: true, totalScore: true },
      });
    } catch (e) {
      // @@unique([answerId, graderId]): a double click or a second tab
      if ((e as { code?: string }).code === 'P2002') throw alreadyGraded();
      throw e;
    }
  }

  /** Records technical terms the transcript got wrong (shared by both evaluators). */
  async termAudit(graderId: string, answerId: string, body: TermAuditRequest): Promise<TermAuditResponse> {
    const a = await this.prisma.answer.findFirst({
      where: { id: answerId, status: 'COMPLETE' },
      select: { question: { select: { keyTerms: true } } },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    const data = {
      expectedTerms: a.question.keyTerms,
      missedTerms: [...new Set(body.missedTerms)],
      notes: body.notes || null,
      auditedById: graderId,
    };
    return this.prisma.transcriptTermAudit.upsert({
      where: { answerId },
      create: { answerId, ...data },
      update: data,
      select: { answerId: true, expectedTerms: true, missedTerms: true, notes: true },
    });
  }
}

function alreadyGraded() {
  return new ApiException(409, 'ALREADY_GRADED', 'You have already graded this answer.');
}
