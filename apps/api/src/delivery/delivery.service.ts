import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TimedWord } from '../transcription/transcription.types.js';
import { computeDeliveryMetrics } from './delivery-metrics.js';

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Reads ONLY the transcript's word timestamps. Writes ONLY to delivery_metrics. */
  async scoreAnswer(answerId: string): Promise<void> {
    const transcript = await this.prisma.transcript.findUniqueOrThrow({ where: { answerId } });
    const m = computeDeliveryMetrics(transcript.words as unknown as TimedWord[]);
    await this.prisma.deliveryMetrics.upsert({
      where: { answerId },
      create: { answerId, ...m },
      update: { ...m },
    });
  }
}
