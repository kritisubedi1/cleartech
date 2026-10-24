import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TRANSCRIPTION_PROVIDER, type TranscriptionProvider } from './transcription.types.js';

const SWEEP_INTERVAL_MS = 10 * 60_000;
const SWEEP_BATCH = 50;

/**
 * Deletes the provider's hosted copy (transcript and uploaded audio) once our own
 * transcript is saved, so audio and text do not stay with AssemblyAI. Failures are
 * left pending and retried by a background sweep; they never fail an answer.
 */
@Injectable()
export class ProviderCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(ProviderCleanupService.name);
  private timer?: ReturnType<typeof setInterval>;
  private sweep?: Promise<void>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly provider: TranscriptionProvider,
  ) {}

  onModuleInit() {
    if (!env().DELETE_PROVIDER_TRANSCRIPTS) return;
    const run = () =>
      void this.cleanupPending().catch(() =>
        this.log.error('Provider copy cleanup failed; will retry'),
      );
    run(); // not awaited: a slow provider must not delay startup
    this.timer = setInterval(run, SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.sweep;
  }

  /** True once the hosted copy is gone. Never throws; a failure stays pending for the sweep. */
  async deleteHostedCopy(transcriptId: string, jobId: string | null): Promise<boolean> {
    if (!env().DELETE_PROVIDER_TRANSCRIPTS || !jobId || !this.provider.deleteJob) return false;
    try {
      await this.provider.deleteJob(jobId);
    } catch {
      this.log.warn(
        `Could not delete the provider copy for transcript ${transcriptId}; will retry`,
      );
      return false;
    }
    // updateMany: the transcript may have been deleted meanwhile (participant withdrawal).
    await this.prisma.transcript.updateMany({
      where: { id: transcriptId },
      data: { providerDeletedAt: new Date() },
    });
    return true;
  }

  cleanupPending(): Promise<void> {
    if (!this.sweep)
      this.sweep = this.sweepPending().finally(() => {
        this.sweep = undefined;
      });
    return this.sweep;
  }

  private async sweepPending() {
    const pending = await this.prisma.transcript.findMany({
      where: { providerJobId: { not: null }, providerDeletedAt: null },
      select: { id: true, providerJobId: true },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });
    for (const t of pending) await this.deleteHostedCopy(t.id, t.providerJobId);
  }
}
