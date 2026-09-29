import { Inject, Injectable, Logger } from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TRANSCRIPTION_PROVIDER, type TranscriptionProvider } from './transcription.types.js';

@Injectable()
export class TranscriptionService {
  private readonly log = new Logger(TranscriptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly provider: TranscriptionProvider,
  ) {}

  async transcribeAnswer(answerId: string): Promise<void> {
    const answer = await this.prisma.answer.findUniqueOrThrow({
      where: { id: answerId },
      include: { question: true },
    });
    if (!answer.audioPath) throw new Error('Answer has no audio');
    const filePath = resolve(env().AUDIO_STORAGE_DIR, answer.audioPath);

    const r = await this.provider.transcribe({ filePath, keyTerms: answer.question.keyTerms });

    await this.prisma.$transaction([
      this.prisma.transcript.upsert({
        where: { answerId },
        create: { answerId, providerJobId: r.providerJobId, text: r.text, words: r.words as object[], confidence: r.confidence },
        update: { providerJobId: r.providerJobId, text: r.text, words: r.words as object[], confidence: r.confidence },
      }),
      this.prisma.answer.update({ where: { id: answerId }, data: { durationMs: r.durationMs ?? undefined } }),
    ]);

    if (env().DELETE_AUDIO_AFTER_TRANSCRIPTION) {
      await unlink(filePath).catch((e) => this.log.warn(`Could not delete audio ${filePath}: ${e}`));
      await this.prisma.answer.update({ where: { id: answerId }, data: { audioPath: null } });
    }
  }
}
