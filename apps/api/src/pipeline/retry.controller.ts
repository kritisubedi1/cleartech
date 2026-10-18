import { Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import type { AnswerStatusResponse, AdminAnswerStatusResponse } from '@cleartech/shared';
import { access } from 'node:fs/promises';
import { AdminGuard } from '../common/admin.guard.js';
import { ApiException } from '../common/api-exception.js';
import { lockSession } from '../common/lock-session.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AudioRetentionService } from '../transcription/audio-retention.service.js';
import { answerFailureMessage } from '../transcription/transcription-error.js';
import { PipelineService } from './pipeline.service.js';

@Controller('admin/answers')
@UseGuards(AdminGuard)
export class RetryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pipeline: PipelineService,
    private readonly audio: AudioRetentionService,
  ) {}

  @Get(':id/status')
  async status(@Param('id') id: string): Promise<AdminAnswerStatusResponse> {
    const a = await this.prisma.answer.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        errorCode: true,
        transcriptionJobId: true,
        transcriptionModel: true,
        audioExpiresAt: true,
      },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    return {
      answerId: a.id,
      status: a.status,
      errorCode: a.errorCode,
      error: a.status === 'FAILED' ? answerFailureMessage(a.errorCode) : null,
      providerJobId: a.transcriptionJobId,
      model: a.transcriptionModel,
      audioExpiresAt: a.audioExpiresAt?.toISOString() ?? null,
    };
  }

  @Post(':id/retry')
  @HttpCode(202)
  async retry(@Param('id') id: string): Promise<AnswerStatusResponse> {
    const existing = await this.prisma.answer.findUnique({
      where: { id },
      select: { sessionId: true },
    });
    if (!existing) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    await this.prisma.$transaction(async (tx) => {
      await lockSession(tx, existing.sessionId);
      const a = await tx.answer.findUnique({ where: { id }, include: { transcript: true } });
      if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
      if (a.status !== 'FAILED')
        throw new ApiException(409, 'CONFLICT', 'Only failed answers can be retried');
      const replacement = await tx.answer.findFirst({
        where: {
          sessionId: a.sessionId,
          questionId: a.questionId,
          id: { not: id },
          OR: [{ attempt: { gt: a.attempt } }, { status: { not: 'FAILED' } }],
        },
      });
      if (replacement)
        throw new ApiException(
          409,
          'ALREADY_ANSWERED',
          'A newer or active answer exists for this question',
        );
      if (!a.transcript && !a.transcriptionJobId) {
        if (!a.audioPath || (a.audioExpiresAt && a.audioExpiresAt <= new Date()))
          throw new ApiException(
            409,
            'AUDIO_REQUIRED',
            'The recording expired or is unavailable. Please record again.',
          );
        try {
          await access(this.audio.filePath(a.audioPath));
        } catch {
          throw new ApiException(
            409,
            'AUDIO_REQUIRED',
            'The recording is unavailable. Please record again.',
          );
        }
      }
      await tx.answer.update({
        where: { id },
        data: { status: 'UPLOADED', errorCode: null, errorMessage: null },
      });
    });
    this.pipeline.run(id);
    return { answerId: id, status: 'UPLOADED', error: null };
  }
}
