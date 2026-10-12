import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  StartSessionRequestSchema,
  type CompleteSessionResponse,
  type SessionDetailResponse,
  type SessionResponse,
  type StartSessionRequest,
} from '@cleartech/shared';
import { ApiException } from '../common/api-exception.js';
import { assertOwner } from '../common/ownership.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js';
import { ConsentGuard } from '../participants/consent.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { usableRubricWhere } from '../questions/rubric-selection.js';

const QUESTIONS_PER_SESSION = 4; // proposal: 3-4 questions per participant

const questionSelect = {
  id: true,
  slug: true,
  track: true,
  title: true,
  prompt: true,
  difficulty: true,
  timeLimitSec: true,
} as const;

@Controller('sessions')
@UseGuards(SessionGuard)
export class SessionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @UseGuards(ConsentGuard)
  async start(
    @Body(new ZodValidationPipe(StartSessionRequestSchema)) body: StartSessionRequest,
    @Req() req: AuthedRequest,
  ): Promise<SessionResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    const pool = await this.prisma.question.findMany({
      where: { track: body.track, isActive: true, rubrics: { some: usableRubricWhere() } },
      select: questionSelect,
    });
    const questions = pool.sort(() => Math.random() - 0.5).slice(0, QUESTIONS_PER_SESSION);
    const session = await this.prisma.interviewSession.create({
      data: { userId: user.id, track: body.track },
    });
    return { sessionId: session.id, track: session.track, questions };
  }

  @Get(':id')
  async get(@Param('id') id: string, @Req() req: AuthedRequest): Promise<SessionDetailResponse> {
    const s = await this.prisma.interviewSession.findUnique({
      where: { id },
      include: {
        answers: {
          select: { id: true, questionId: true, status: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!s) throw new ApiException(404, 'NOT_FOUND', 'Session not found');
    assertOwner(s.userId, req.auth!.userId);
    return {
      sessionId: s.id,
      track: s.track,
      status: s.status,
      startedAt: s.startedAt.toISOString(),
      completedAt: s.completedAt?.toISOString() ?? null,
      answers: s.answers.map((a) => ({
        answerId: a.id,
        questionId: a.questionId,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  // safe to call twice
  @Post(':id/complete')
  async complete(
    @Param('id') id: string,
    @Req() req: AuthedRequest,
  ): Promise<CompleteSessionResponse> {
    const s = await this.prisma.interviewSession.findUnique({ where: { id } });
    if (!s) throw new ApiException(404, 'NOT_FOUND', 'Session not found');
    assertOwner(s.userId, req.auth!.userId);
    const done =
      s.status === 'IN_PROGRESS'
        ? await this.prisma.interviewSession.update({
            where: { id },
            data: { status: 'COMPLETED', completedAt: new Date() },
          })
        : s;
    return {
      sessionId: done.id,
      status: done.status,
      completedAt: done.completedAt?.toISOString() ?? null,
    };
  }
}
