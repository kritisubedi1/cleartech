import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { QuestionListQuerySchema, type QuestionListQuery, type QuestionSummary } from '@cleartech/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SessionGuard } from '../auth/session.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { usableRubricWhere } from './rubric-selection.js';

@Controller('questions')
@UseGuards(SessionGuard)
export class QuestionsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Public list: never includes rubrics or reference answers. */
  @Get()
  async list(
    @Query(new ZodValidationPipe(QuestionListQuerySchema)) query: QuestionListQuery,
  ): Promise<QuestionSummary[]> {
    return this.prisma.question.findMany({
      where: { isActive: true, ...(query.track && { track: query.track }), rubrics: { some: usableRubricWhere() } },
      select: { id: true, slug: true, track: true, title: true, prompt: true, difficulty: true, timeLimitSec: true },
      orderBy: [{ track: 'asc' }, { difficulty: 'asc' }],
    });
  }
}
