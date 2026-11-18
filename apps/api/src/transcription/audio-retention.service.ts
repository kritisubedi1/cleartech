import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { env } from '../config/env.js';
import { lockSession } from '../common/lock-session.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AudioRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(AudioRetentionService.name);
  private timer?: ReturnType<typeof setInterval>;
  private sweep?: Promise<void>;

  async onModuleInit() {
    await this.cleanupExpired();
    this.timer = setInterval(() => {
      void this.cleanupExpired().catch(() =>
        this.log.error('Failed audio cleanup failed; will retry'),
      );
    }, 60000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.sweep;
  }

  filePath(audioPath: string): string {
    const root = resolve(env().AUDIO_STORAGE_DIR);
    const target = resolve(root, audioPath);
    const rel = relative(root, target);
    if (!rel || rel.startsWith('..') || isAbsolute(rel))
      throw new Error('Invalid audio storage path');
    return target;
  }

  /** If deleting the file fails, keep its path in the database so a later sweep can try again. */
  async remove(
    answerId: string,
    audioPath: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    try {
      await unlink(this.filePath(audioPath));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.log.warn(`Could not delete audio for answer ${answerId}; will retry`);
        return false;
      }
    }
    await db.answer.update({
      where: { id: answerId },
      data: { audioPath: null, audioExpiresAt: null },
    });
    return true;
  }

  cleanupExpired(): Promise<void> {
    if (!this.sweep)
      this.sweep = this.sweepExpired().finally(() => {
        this.sweep = undefined;
      });
    return this.sweep;
  }

  private async sweepExpired() {
    const now = new Date();
    const expired = await this.prisma.answer.findMany({
      where: {
        audioPath: { not: null },
        audioExpiresAt: { lte: now },
        status: { in: ['FAILED', 'COMPLETE'] },
      },
      select: { id: true, sessionId: true },
    });
    for (const item of expired) {
      await this.prisma.$transaction(async (tx) => {
        await lockSession(tx, item.sessionId);
        const a = await tx.answer.findUnique({ where: { id: item.id } });
        if (
          !a?.audioPath ||
          !a.audioExpiresAt ||
          a.audioExpiresAt > now ||
          !['FAILED', 'COMPLETE'].includes(a.status)
        )
          return;
        await this.remove(a.id, a.audioPath, tx);
      });
    }
  }

  constructor(private readonly prisma: PrismaService) {}
}
