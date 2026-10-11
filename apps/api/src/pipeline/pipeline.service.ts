import { Injectable, Logger } from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { env } from '../config/env.js';
import { ContentGradingService } from '../content-grading/content-grading.service.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TranscriptionService } from '../transcription/transcription.service.js';

/**
 * Orchestrator: the ONLY place that knows about both pipelines.
 *
 *   audio -> transcribe -> +--> content grading   (writes content_grades)
 *                          +--> delivery metrics  (writes delivery_metrics)
 *
 * The two branches run in parallel and never exchange data.
 * v1 runs in-process (fine for a 10-15 person pilot). If load grows, swap for a queue (BullMQ).
 */
@Injectable()
export class PipelineService {
  private readonly log = new Logger(PipelineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly transcription: TranscriptionService,
    private readonly content: ContentGradingService,
    private readonly delivery: DeliveryService,
  ) {}

  /** Fire-and-forget from the controller; clients poll GET /answers/:id/status. */
  run(answerId: string): void {
    void this.process(answerId);
  }

  async process(answerId: string): Promise<void> {
    try {
      await this.setStatus(answerId, 'TRANSCRIBING');
      await this.transcription.transcribeAnswer(answerId);
      await this.setStatus(answerId, 'TRANSCRIBED');

      await this.setStatus(answerId, 'SCORING');
      const [c, d] = await Promise.allSettled([
        this.content.gradeAnswer(answerId),
        this.delivery.scoreAnswer(answerId),
      ]);
      const failures = [c, d]
        .map((r, i) => (r.status === 'rejected' ? `${i === 0 ? 'content' : 'delivery'}: ${String(r.reason)}` : null))
        .filter(Boolean);
      if (failures.length) throw new Error(failures.join('; '));

      await this.setStatus(answerId, 'COMPLETE');
    } catch (e) {
      this.log.error(`Pipeline failed for answer ${answerId}: ${e}`);
      await this.prisma.answer
        .update({ where: { id: answerId }, data: { status: 'FAILED', errorMessage: String(e).slice(0, 1000) } })
        .catch(() => undefined);
      await this.removeAudio(answerId);
    }
  }

  // they have to record again anyway, no reason to keep the audio
  private async removeAudio(answerId: string) {
    const a = await this.prisma.answer
      .findUnique({ where: { id: answerId }, select: { audioPath: true } })
      .catch(() => null);
    if (!a?.audioPath) return;
    await unlink(resolve(env().AUDIO_STORAGE_DIR, a.audioPath)).catch(() => undefined);
    await this.prisma.answer
      .update({ where: { id: answerId }, data: { audioPath: null } })
      .catch(() => undefined);
  }

  private setStatus(id: string, status: 'TRANSCRIBING' | 'TRANSCRIBED' | 'SCORING' | 'COMPLETE') {
    return this.prisma.answer.update({ where: { id }, data: { status, errorMessage: null } });
  }
}
