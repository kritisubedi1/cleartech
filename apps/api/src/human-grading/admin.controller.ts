import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/admin.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toCsv } from './export-csv.js';

/**
 * Researcher exports. All require `Authorization: Bearer <ADMIN_TOKEN>`.
 * Grading itself happens on the evaluator screen (grader.controller.ts), where each
 * evaluator logs in as themselves.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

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
