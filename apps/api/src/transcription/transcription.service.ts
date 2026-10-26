import { Inject, Injectable } from '@nestjs/common';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TRANSCRIPTION_PROVIDER, type TranscriptionProvider } from './transcription.types.js';
import { AudioRetentionService } from './audio-retention.service.js';
import { ProviderCleanupService } from './provider-cleanup.service.js';
import { TranscriptionError } from './transcription-error.js';
import { transcriptionKeyTerms } from './spoken-terms.js';

@Injectable()
export class TranscriptionService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly provider: TranscriptionProvider,
    private readonly audio: AudioRetentionService,
    private readonly providerCleanup: ProviderCleanupService,
  ) {}

  async transcribeAnswer(answerId: string): Promise<void> {
    const answer = await this.prisma.answer.findUniqueOrThrow({
      where: { id: answerId },
      include: { question: true, transcript: true },
    });
    if (answer.transcript) return;
    if (!answer.audioPath && !answer.transcriptionJobId)
      throw new TranscriptionError('AUDIO_UNAVAILABLE', 'Answer has no recording or provider job');
    const filePath = answer.audioPath ? this.audio.filePath(answer.audioPath) : null;

    const r = await this.provider.transcribe({
      filePath,
      keyTerms: transcriptionKeyTerms(answer.question.keyTerms),
      jobId: answer.transcriptionJobId,
      onJob: async (id, model) => {
        await this.prisma.answer.update({
          where: { id: answerId },
          data: { transcriptionJobId: id, transcriptionModel: model },
        });
      },
    });

    const [saved] = await this.prisma.$transaction([
      this.prisma.transcript.upsert({
        where: { answerId },
        create: {
          answerId,
          providerJobId: r.providerJobId,
          text: r.text,
          words: r.words as object[],
          confidence: r.confidence,
        },
        update: {
          providerJobId: r.providerJobId,
          text: r.text,
          words: r.words as object[],
          confidence: r.confidence,
        },
      }),
      this.prisma.answer.update({
        where: { id: answerId },
        data: { durationMs: r.durationMs ?? undefined },
      }),
    ]);

    if (env().DELETE_AUDIO_AFTER_TRANSCRIPTION && answer.audioPath) {
      // Keep a cleanup deadline even if unlink fails; transcript remains usable.
      await this.prisma.answer.update({
        where: { id: answerId },
        data: { audioExpiresAt: new Date() },
      });
      await this.audio.remove(answerId, answer.audioPath);
    }

    // Our copy is saved, so the provider's copy is no longer needed.
    await this.providerCleanup.deleteHostedCopy(saved.id, r.providerJobId);
  }
}
