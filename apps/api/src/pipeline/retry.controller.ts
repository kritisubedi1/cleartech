import { Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import type { AnswerStatusResponse, AdminAnswerStatusResponse } from '@cleartech/shared';
import { AdminGuard } from '../common/admin.guard.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { answerFailureMessage } from '../transcription/transcription-error.js';
import { AnswerRetryService, studentCanRetry } from './answer-retry.service.js';

@Controller('admin/answers')
@UseGuards(AdminGuard)
export class RetryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly retries: AnswerRetryService,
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
        audioPath: true,
        audioExpiresAt: true,
        transcript: { select: { id: true } },
      },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    return {
      answerId: a.id,
      status: a.status,
      error: a.status === 'FAILED' ? answerFailureMessage(a.errorCode) : null,
      canRetry: studentCanRetry({ ...a, hasTranscript: a.transcript !== null }),
      errorCode: a.errorCode,
      providerJobId: a.transcriptionJobId,
      model: a.transcriptionModel,
      audioExpiresAt: a.audioExpiresAt?.toISOString() ?? null,
    };
  }

  // admins can retry any failed answer, not just the temporary failures students can
  @Post(':id/retry')
  @HttpCode(202)
  retry(@Param('id') id: string): Promise<AnswerStatusResponse> {
    return this.retries.retryForAdmin(id);
  }
}
