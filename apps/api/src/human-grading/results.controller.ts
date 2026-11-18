import { Controller, Get, UseGuards } from '@nestjs/common';
import type { ResultsSummary, Track } from '@cleartech/shared';
import { SessionGuard } from '../auth/session.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ResultsGuard } from './results.guard.js';
import { summarizeResults } from './results.js';

/** Live agreement view for the research team (ADMIN only). */
@Controller('results')
@UseGuards(SessionGuard, ResultsGuard)
export class ResultsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  async summary(): Promise<ResultsSummary> {
    const answers = await this.prisma.answer.findMany({
      where: { status: 'COMPLETE' },
      orderBy: { createdAt: 'asc' },
      include: {
        session: { include: { user: { select: { participantCode: true } } } },
        question: { select: { slug: true, track: true } },
        rubric: { select: { maxScore: true } },
        contentGrade: { include: { scores: { include: { criterion: { select: { key: true } } } } } },
        humanGrades: {
          orderBy: { createdAt: 'asc' },
          include: { scores: { include: { criterion: { select: { key: true } } } } },
        },
      },
    });
    const byKey = (scores: { pointsAwarded: number; criterion: { key: string } }[]) =>
      Object.fromEntries(scores.map((s) => [s.criterion.key, s.pointsAwarded]));
    return summarizeResults(
      answers.map((a) => ({
        answerId: a.id,
        participantCode: a.session.user.participantCode ?? 'unknown',
        track: a.question.track as Track,
        questionSlug: a.question.slug,
        maxScore: a.rubric.maxScore,
        ai: a.contentGrade
          ? { total: a.contentGrade.totalScore, criteria: byKey(a.contentGrade.scores) }
          : null,
        humans: a.humanGrades.map((h) => ({ total: h.totalScore, criteria: byKey(h.scores) })),
      })),
    );
  }
}
