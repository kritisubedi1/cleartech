import { ProviderCleanupService } from './provider-cleanup.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { TranscriptionProvider } from './transcription.types.js';

const config = { DELETE_PROVIDER_TRANSCRIPTS: true };
vi.mock('../config/env.js', () => ({ env: () => config }));

describe('provider copy cleanup', () => {
  function setup(pending: Array<{ id: string; providerJobId: string | null }> = []) {
    const db = {
      transcript: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findMany: vi.fn().mockResolvedValue(pending),
      },
    };
    const provider = {
      transcribe: vi.fn(),
      deleteJob: vi.fn().mockResolvedValue(undefined),
    };
    const service = new ProviderCleanupService(
      db as unknown as PrismaService,
      provider as unknown as TranscriptionProvider,
    );
    return { db, provider, service };
  }

  afterEach(() => {
    config.DELETE_PROVIDER_TRANSCRIPTS = true;
  });

  it('deletes the hosted copy and records when it was deleted', async () => {
    const s = setup();
    await expect(s.service.deleteHostedCopy('t1', 'job-1')).resolves.toBe(true);
    expect(s.provider.deleteJob).toHaveBeenCalledWith('job-1');
    expect(s.db.transcript.updateMany).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { providerDeletedAt: expect.any(Date) },
    });
  });

  it('leaves the copy pending, without throwing, when the provider fails', async () => {
    const s = setup();
    s.provider.deleteJob.mockRejectedValue(new Error('down'));
    await expect(s.service.deleteHostedCopy('t1', 'job-1')).resolves.toBe(false);
    expect(s.db.transcript.updateMany).not.toHaveBeenCalled();
  });

  it('does nothing when there is no job or the setting is off', async () => {
    const s = setup();
    await expect(s.service.deleteHostedCopy('t1', null)).resolves.toBe(false);
    config.DELETE_PROVIDER_TRANSCRIPTS = false;
    await expect(s.service.deleteHostedCopy('t1', 'job-1')).resolves.toBe(false);
    expect(s.provider.deleteJob).not.toHaveBeenCalled();
  });

  it('retries every pending copy in the sweep', async () => {
    const s = setup([
      { id: 't1', providerJobId: 'job-1' },
      { id: 't2', providerJobId: 'job-2' },
    ]);
    s.provider.deleteJob.mockRejectedValueOnce(new Error('down'));
    await s.service.cleanupPending();
    expect(s.db.transcript.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { providerJobId: { not: null }, providerDeletedAt: null } }),
    );
    expect(s.provider.deleteJob).toHaveBeenCalledTimes(2);
    expect(s.db.transcript.updateMany).toHaveBeenCalledTimes(1);
  });
});
