import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import type {
  AnswerStatus,
  ConsoleOverview,
  ConsoleParticipant,
  ConsoleQuestion,
  Track,
} from '@cleartech/shared';
import { SessionGuard } from '../auth/session.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { dailyCounts, gradeSplit, latest, statusCounts } from './console.js';
import { toCsv } from './export-csv.js';
import { ApiException } from '../common/api-exception.js';
import {
  answerRows,
  criterionScoreRows,
  deliveryRows,
  findPersonalData,
} from './research-export.js';
import { ResultsGuard } from './results.guard.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Same check as the export script: refuse the file if anything looks like personal data. */
function safeCsv(csv: string): string {
  const problems = findPersonalData(csv);
  if (problems.length > 0)
    throw new ApiException(
      409,
      'CONFLICT',
      'This export looks like it has personal data in it, so it was not sent. Run the export script to see what it found.',
    );
  return csv;
}

/**
 * Admin console (ADMIN only, logged in as themselves). Read only: nothing here changes data.
 * Participants show up by code only, and grader rows carry counts, never the marks they gave.
 */
@Controller('console')
@UseGuards(SessionGuard, ResultsGuard)
export class ConsoleController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async overview(): Promise<ConsoleOverview> {
    const now = new Date();
    const since14 = new Date(now.getTime() - 14 * DAY_MS);
    const since7 = new Date(now.getTime() - 7 * DAY_MS);

    const [
      participants,
      consented,
      active,
      roundsByStatus,
      answersByStatus,
      complete,
      evaluators,
      activeQuestions,
      totalQuestions,
      lastTwoWeeks,
      failed,
      recent,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: 'PARTICIPANT' } }),
      this.prisma.user.count({ where: { role: 'PARTICIPANT', consentGivenAt: { not: null } } }),
      this.prisma.user.count({
        where: { role: 'PARTICIPANT', sessions: { some: { startedAt: { gte: since7 } } } },
      }),
      this.prisma.interviewSession.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.answer.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.answer.findMany({
        where: { status: 'COMPLETE' },
        select: { _count: { select: { humanGrades: true } } },
      }),
      this.prisma.user.findMany({
        where: { role: { in: ['GRADER', 'ADMIN'] } },
        orderBy: { createdAt: 'asc' },
        select: {
          displayName: true,
          role: true,
          humanGrades: { select: { createdAt: true } },
        },
      }),
      this.prisma.question.count({ where: { isActive: true } }),
      this.prisma.question.count(),
      this.prisma.answer.findMany({
        where: { createdAt: { gte: since14 } },
        select: { createdAt: true },
      }),
      this.prisma.answer.findMany({
        where: { status: 'FAILED' },
        orderBy: { updatedAt: 'desc' },
        take: 10,
        include: {
          question: { select: { title: true } },
          session: { select: { user: { select: { participantCode: true } } } },
        },
      }),
      this.prisma.answer.findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
        include: {
          question: { select: { title: true, track: true } },
          session: { select: { user: { select: { participantCode: true } } } },
        },
      }),
    ]);

    const rounds = Object.fromEntries(roundsByStatus.map((r) => [r.status, r._count._all]));
    const split = gradeSplit(complete.map((a) => a._count.humanGrades));

    return {
      participants: { total: participants, consented, activeLast7Days: active },
      rounds: {
        total: roundsByStatus.reduce((s, r) => s + r._count._all, 0),
        completed: rounds.COMPLETED ?? 0,
        inProgress: rounds.IN_PROGRESS ?? 0,
        abandoned: rounds.ABANDONED ?? 0,
      },
      answers: {
        total: answersByStatus.reduce((s, r) => s + r._count._all, 0),
        byStatus: statusCounts(
          answersByStatus.map((r) => ({ status: r.status as AnswerStatus, count: r._count._all })),
        ),
      },
      grading: {
        ...split,
        // only people who can grade; an admin who never grades still shows with 0
        graders: evaluators.map((g) => {
          const graded = g.humanGrades.length;
          return {
            name: g.displayName ?? 'Evaluator',
            role: g.role as 'GRADER' | 'ADMIN',
            graded,
            remaining: Math.max(0, split.completeAnswers - graded),
            lastGradedAt: latest(g.humanGrades.map((h) => h.createdAt))?.toISOString() ?? null,
          };
        }),
      },
      questions: { active: activeQuestions, total: totalQuestions },
      activity: dailyCounts(
        lastTwoWeeks.map((a) => a.createdAt),
        now,
      ),
      failed: failed.map((a) => ({
        answerId: a.id,
        participantCode: a.session.user.participantCode ?? 'unknown',
        questionTitle: a.question.title,
        errorCode: a.errorCode,
        attempt: a.attempt,
        updatedAt: a.updatedAt.toISOString(),
      })),
      recent: recent.map((a) => ({
        answerId: a.id,
        participantCode: a.session.user.participantCode ?? 'unknown',
        questionTitle: a.question.title,
        track: a.question.track as Track,
        status: a.status as AnswerStatus,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  @Get('participants')
  async participants(): Promise<ConsoleParticipant[]> {
    const users = await this.prisma.user.findMany({
      where: { role: 'PARTICIPANT' },
      orderBy: { participantCode: 'asc' },
      select: {
        participantCode: true,
        consentVersion: true,
        consentGivenAt: true,
        createdAt: true,
        sessions: {
          select: {
            status: true,
            track: true,
            startedAt: true,
            completedAt: true,
            answers: { select: { status: true, createdAt: true } },
          },
        },
      },
    });
    return users.map((u) => {
      const answers = u.sessions.flatMap((s) => s.answers);
      return {
        participantCode: u.participantCode ?? 'unknown',
        consentVersion: u.consentVersion,
        consentGivenAt: u.consentGivenAt?.toISOString() ?? null,
        joinedAt: u.createdAt.toISOString(),
        lastActiveAt:
          latest([
            ...u.sessions.flatMap((s) => [s.startedAt, s.completedAt]),
            ...answers.map((a) => a.createdAt),
          ])?.toISOString() ?? null,
        rounds: u.sessions.length,
        completedRounds: u.sessions.filter((s) => s.status === 'COMPLETED').length,
        answers: answers.length,
        failedAnswers: answers.filter((a) => a.status === 'FAILED').length,
        tracks: [...new Set(u.sessions.map((s) => s.track as Track))],
      };
    });
  }

  @Get('questions')
  async questions(): Promise<ConsoleQuestion[]> {
    const rows = await this.prisma.question.findMany({
      orderBy: [{ track: 'asc' }, { slug: 'asc' }],
      include: {
        rubrics: {
          orderBy: { version: 'desc' },
          take: 1,
          include: { _count: { select: { criteria: true } } },
        },
        _count: { select: { answers: true } },
      },
    });
    return rows.map((q) => {
      const r = q.rubrics[0];
      return {
        slug: q.slug,
        title: q.title,
        track: q.track as Track,
        difficulty: q.difficulty,
        timeLimitSec: q.timeLimitSec,
        isActive: q.isActive,
        rubricVersion: r?.version ?? null,
        rubricStatus: r?.status ?? null,
        maxScore: r?.maxScore ?? null,
        criteria: r?._count.criteria ?? 0,
        answers: q._count.answers,
      };
    });
  }

  // The same research exports as /admin/export, but for a logged-in admin instead of a token.
  @Get('export/criterion-scores.csv')
  @Header('Content-Type', 'text/csv')
  async exportScores() {
    return safeCsv(toCsv(await criterionScoreRows(this.prisma)));
  }

  @Get('export/answers.csv')
  @Header('Content-Type', 'text/csv')
  async exportAnswers() {
    return safeCsv(toCsv(await answerRows(this.prisma)));
  }

  @Get('export/delivery.csv')
  @Header('Content-Type', 'text/csv')
  async exportDelivery() {
    return safeCsv(toCsv(await deliveryRows(this.prisma)));
  }
}
