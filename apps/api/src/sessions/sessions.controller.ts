import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { StartSessionRequestSchema, type SessionResponse, type StartSessionRequest } from '@cleartech/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { usableRubricWhere } from '../questions/rubric-selection.js';

const QUESTIONS_PER_SESSION = 4; // proposal: 3-4 questions per participant

const questionSelect = {
  id: true, slug: true, track: true, title: true, prompt: true, difficulty: true, timeLimitSec: true,
} as const;

@Controller('sessions')
export class SessionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  async start(
    @Body(new ZodValidationPipe(StartSessionRequestSchema)) body: StartSessionRequest,
  ): Promise<SessionResponse> {
    const user = await this.prisma.user.upsert({
      where: { participantCode: body.participantCode },
      create: { participantCode: body.participantCode, role: 'PARTICIPANT' },
      update: {},
    });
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
  async get(@Param('id') id: string) {
    const s = await this.prisma.interviewSession.findUnique({
      where: { id },
      include: { answers: { select: { id: true, questionId: true, status: true, createdAt: true } } },
    });
    if (!s) throw new NotFoundException();
    return s;
  }

  @Post(':id/complete')
  async complete(@Param('id') id: string) {
    return this.prisma.interviewSession.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date() },
      select: { id: true, status: true, completedAt: true },
    });
  }
}
