import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { env } from '../config/env.js';
import { ContentGradingService } from '../content-grading/content-grading.service.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TranscriptionService } from '../transcription/transcription.service.js';
import { TranscriptionError } from '../transcription/transcription-error.js';

/** Runs each answer through transcription and then both pipelines. Content and delivery never share data. */
@Injectable()
export class PipelineService implements OnModuleInit {
  private readonly log = new Logger(PipelineService.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly transcription: TranscriptionService,
    private readonly content: ContentGradingService,
    private readonly delivery: DeliveryService,
  ) {}

  async onModuleInit() {
    // The pilot runs one API process, so after a restart nothing is really still running.
    // Mark those answers as failed instead of leaving them stuck on "processing".
    await this.prisma.answer.updateMany({
      where: { status: { in: ['UPLOADED', 'TRANSCRIBING', 'TRANSCRIBED', 'SCORING'] } },
      data: {
        status: 'FAILED',
        errorCode: 'PROCESS_INTERRUPTED',
        errorMessage: 'API process restarted',
      },
    });
    await this.prisma.answer.updateMany({
      where: { status: 'FAILED', audioPath: { not: null }, audioExpiresAt: null },
      data: { audioExpiresAt: this.retentionDeadline() },
    });
  }

  run(answerId: string): void {
    void this.process(answerId).catch(() =>
      this.log.error(`Could not persist pipeline state for ${answerId}`),
    );
  }

  async process(answerId: string): Promise<void> {
    if (this.running.has(answerId)) return;
    this.running.add(answerId);
    let stage: 'transcription' | 'scoring' = 'transcription';
    try {
      const saved = await this.prisma.answer.findUniqueOrThrow({
        where: { id: answerId },
        include: { transcript: true, contentGrade: true, deliveryMetrics: true },
      });
      if (saved.status === 'COMPLETE') return;
      if (!saved.transcript) {
        await this.setStatus(answerId, 'TRANSCRIBING');
        await this.transcription.transcribeAnswer(answerId);
      }
      await this.setStatus(answerId, 'TRANSCRIBED');
      stage = 'scoring';
      await this.setStatus(answerId, 'SCORING');
      const outcomes = await Promise.allSettled([
        saved.contentGrade ? Promise.resolve() : this.content.gradeAnswer(answerId),
        saved.deliveryMetrics ? Promise.resolve() : this.delivery.scoreAnswer(answerId),
      ]);
      if (outcomes.some((r) => r.status === 'rejected'))
        throw new Error('Feedback processing failed');
      await this.setStatus(answerId, 'COMPLETE');
    } catch (e) {
      const code =
        e instanceof TranscriptionError
          ? e.code
          : stage === 'scoring'
            ? 'SCORING_FAILED'
            : 'PROCESSING_FAILED';
      // raw provider errors can contain private data, so only our own messages are saved
      const message = e instanceof TranscriptionError ? e.message : 'Answer processing failed';
      this.log.warn(`Pipeline failed for answer ${answerId}: ${code}`);
      await this.prisma.$transaction(async (tx) => {
        await tx.answer.update({
          where: { id: answerId },
          data: { status: 'FAILED', errorCode: code, errorMessage: message },
        });
        await tx.answer.updateMany({
          where: { id: answerId, audioPath: { not: null }, audioExpiresAt: null },
          data: { audioExpiresAt: this.retentionDeadline() },
        });
      });
    } finally {
      this.running.delete(answerId);
    }
  }

  private retentionDeadline() {
    return new Date(Date.now() + env().FAILED_AUDIO_RETENTION_HOURS * 3600000);
  }

  private setStatus(id: string, status: 'TRANSCRIBING' | 'TRANSCRIBED' | 'SCORING' | 'COMPLETE') {
    return this.prisma.answer.update({
      where: { id },
      data: { status, errorMessage: null, errorCode: null },
    });
  }
}
