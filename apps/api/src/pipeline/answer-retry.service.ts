import { Injectable } from '@nestjs/common';
import type { AnswerStatusResponse } from '@cleartech/shared';
import { access } from 'node:fs/promises';
import { ApiException } from '../common/api-exception.js';
import { lockSession } from '../common/lock-session.js';
import { assertOwner } from '../common/ownership.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AudioRetentionService } from '../transcription/audio-retention.service.js';
import { STUDENT_RETRYABLE_FAILURES } from '../transcription/transcription-error.js';
import { PipelineService } from './pipeline.service.js';

/** The fields needed to decide whether a student can retry an answer. */
export interface RetryCheck {
  status: string;
  errorCode: string | null;
  transcriptionJobId: string | null;
  audioPath: string | null;
  audioExpiresAt: Date | null;
  hasTranscript: boolean;
}

/**
 * Should the student see "Try again"? Only after a temporary failure, and only while
 * there is still something to run again: a saved transcript, a provider job to resume,
 * or a recording that hasn't expired. Otherwise they are asked to record again.
 */
export function studentCanRetry(a: RetryCheck, now = new Date()): boolean {
  if (a.status !== 'FAILED' || !STUDENT_RETRYABLE_FAILURES.has(a.errorCode ?? '')) return false;
  if (a.hasTranscript || a.transcriptionJobId) return true;
  return a.audioPath !== null && (a.audioExpiresAt === null || a.audioExpiresAt > now);
}

/**
 * Runs a FAILED answer through the pipeline again. Used by the admin endpoint and by
 * students (CT-17). Both go through the same checks, inside a session lock, so a retry
 * can never race a new upload or create a second active answer for the question.
 */
@Injectable()
export class AnswerRetryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pipeline: PipelineService,
    private readonly audio: AudioRetentionService,
  ) {}

  /** Students may only retry their own answer, and only after a temporary failure. */
  async retryForStudent(id: string, userId: string): Promise<AnswerStatusResponse> {
    return this.retry(id, { userId });
  }

  async retryForAdmin(id: string): Promise<AnswerStatusResponse> {
    return this.retry(id, {});
  }

  private async retry(id: string, opts: { userId?: string }): Promise<AnswerStatusResponse> {
    const existing = await this.prisma.answer.findUnique({
      where: { id },
      select: { sessionId: true, session: { select: { userId: true } } },
    });
    if (!existing) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    if (opts.userId) assertOwner(existing.session.userId, opts.userId);

    await this.prisma.$transaction(async (tx) => {
      await lockSession(tx, existing.sessionId);
      const a = await tx.answer.findUnique({ where: { id }, include: { transcript: true } });
      if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
      if (a.status !== 'FAILED')
        throw new ApiException(409, 'CONFLICT', 'Only failed answers can be retried');
      if (opts.userId && !STUDENT_RETRYABLE_FAILURES.has(a.errorCode ?? ''))
        throw new ApiException(
          409,
          'CONFLICT',
          "This answer can't be processed again. Please record it again.",
        );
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
    return { answerId: id, status: 'UPLOADED', error: null, canRetry: false };
  }
}
