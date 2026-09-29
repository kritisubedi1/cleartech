import { Controller, Get, Query } from '@nestjs/common';
import { TRACKS, type QuestionSummary, type Track } from '@cleartech/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { usableRubricWhere } from './rubric-selection.js';

@Controller('questions')
export class QuestionsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Public list: never includes rubrics or reference answers. */
  @Get()
  async list(@Query('track') track?: string): Promise<QuestionSummary[]> {
    const t = TRACKS.includes(track as Track) ? (track as Track) : undefined;
    return this.prisma.question.findMany({
      where: { isActive: true, ...(t && { track: t }), rubrics: { some: usableRubricWhere() } },
      select: { id: true, slug: true, track: true, title: true, prompt: true, difficulty: true, timeLimitSec: true },
      orderBy: [{ track: 'asc' }, { difficulty: 'asc' }],
    });
  }
}
