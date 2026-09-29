import {
  BadRequestException, Body, Controller, Get, Header, NotFoundException, Param, Post, Query, UseGuards,
} from '@nestjs/common';
import {
  HumanGradeRequestSchema, TermAuditRequestSchema, type HumanGradeRequest, type TermAuditRequest,
} from '@cleartech/shared';
import { AdminGuard } from '../common/admin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toCsv } from './export-csv.js';

/**
 * Grader + researcher endpoints. All require `Authorization: Bearer <ADMIN_TOKEN>`.
 * Grading is BLINDED: the queue never returns the AI score or the other grader's score.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('graders')
  graders() {
    return this.prisma.user.findMany({
      where: { role: { in: ['GRADER', 'ADMIN'] } },
      select: { id: true, displayName: true, email: true, role: true },
    });
  }

  /** Completed answers this grader has not graded yet. Transcript + rubric only. */
  @Get('grading-queue')
  async queue(@Query('graderId') graderId: string) {
    if (!graderId) throw new BadRequestException('graderId required');
    const answers = await this.prisma.answer.findMany({
      where: { status: 'COMPLETE', humanGrades: { none: { graderId } } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        question: { select: { slug: true, title: true, prompt: true, track: true } },
        transcript: { select: { text: true } },
        rubric: {
          select: {
            version: true, maxScore: true, referenceAnswer: true,
            criteria: {
              orderBy: { sortOrder: 'asc' },
              select: { key: true, description: true, points: true, acceptablePhrasings: true, commonMisconceptions: true },
            },
          },
        },
      },
    });
    return answers;
  }

  @Post('answers/:id/human-grades')
  async grade(
    @Param('id') answerId: string,
    @Body(new ZodValidationPipe(HumanGradeRequestSchema)) body: HumanGradeRequest,
  ) {
    const answer = await this.prisma.answer.findUnique({
      where: { id: answerId },
      include: { rubric: { include: { criteria: true } } },
    });
    if (!answer) throw new NotFoundException();
    const byKey = new Map(answer.rubric.criteria.map((c) => [c.key, c]));
    for (const s of body.scores) {
      const c = byKey.get(s.criterionKey);
      if (!c) throw new BadRequestException(`Unknown criterion ${s.criterionKey}`);
      if (s.pointsAwarded > c.points) throw new BadRequestException(`${s.criterionKey}: max ${c.points}`);
    }
    if (body.scores.length !== byKey.size) throw new BadRequestException('Score every criterion');

    return this.prisma.humanGrade.create({
      data: {
        answerId,
        graderId: body.graderId,
        rubricId: answer.rubricId,
        notes: body.notes,
        totalScore: body.scores.reduce((s, x) => s + x.pointsAwarded, 0),
        scores: {
          create: body.scores.map((s) => ({
            criterionId: byKey.get(s.criterionKey)!.id,
            pointsAwarded: s.pointsAwarded,
            comment: s.comment,
          })),
        },
      },
      select: { id: true, totalScore: true },
    });
  }

  /** Risk mitigation: record technical terms the transcript got wrong. */
  @Post('answers/:id/term-audit')
  async termAudit(
    @Param('id') answerId: string,
    @Body(new ZodValidationPipe(TermAuditRequestSchema)) body: TermAuditRequest,
  ) {
    const a = await this.prisma.answer.findUniqueOrThrow({ where: { id: answerId }, include: { question: true } });
    const data = {
      expectedTerms: a.question.keyTerms, missedTerms: body.missedTerms, notes: body.notes, auditedById: body.auditedById,
    };
    return this.prisma.transcriptTermAudit.upsert({ where: { answerId }, create: { answerId, ...data }, update: data });
  }

  /**
   * Long-format export for analysis/agreement.py:
   * one row per (answer, criterion, rater) where rater is "ai" or the grader id.
   */
  @Get('export/criterion-scores.csv')
  @Header('Content-Type', 'text/csv')
  async exportScores() {
    const answers = await this.prisma.answer.findMany({
      where: { status: 'COMPLETE' },
      include: {
        session: { include: { user: { select: { participantCode: true } } } },
        question: { select: { slug: true, track: true } },
        rubric: { select: { version: true } },
        contentGrade: { include: { scores: { include: { criterion: true } } } },
        humanGrades: { include: { scores: { include: { criterion: true } } } },
      },
    });
    const rows = answers.flatMap((a) => {
      const base = {
        answer_id: a.id,
        participant: a.session.user.participantCode,
        question_slug: a.question.slug,
        track: a.question.track,
        rubric_version: a.rubric.version,
      };
      const ai = (a.contentGrade?.scores ?? []).map((s) => ({
        ...base, criterion_key: s.criterion.key, max_points: s.criterion.points, rater: 'ai', points: s.pointsAwarded,
      }));
      const humans = a.humanGrades.flatMap((h) =>
        h.scores.map((s) => ({
          ...base, criterion_key: s.criterion.key, max_points: s.criterion.points, rater: h.graderId, points: s.pointsAwarded,
        })),
      );
      return [...ai, ...humans];
    });
    return toCsv(rows);
  }

  @Get('export/delivery.csv')
  @Header('Content-Type', 'text/csv')
  async exportDelivery() {
    const rows = await this.prisma.deliveryMetrics.findMany({
      include: { answer: { include: { question: { select: { slug: true, track: true } } } } },
    });
    return toCsv(
      rows.map((d) => ({
        answer_id: d.answerId, question_slug: d.answer.question.slug, track: d.answer.question.track,
        rules_version: d.rulesVersion, wpm: d.wordsPerMinute, filler_count: d.fillerCount,
        filler_per_min: d.fillerPerMinute, pause_count: d.pauseCount, long_pause_count: d.longPauseCount,
        mean_pause_ms: d.meanPauseMs, speaking_time_ms: d.speakingTimeMs,
      })),
    );
  }
}
