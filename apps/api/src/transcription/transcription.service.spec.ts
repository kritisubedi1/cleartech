import { TranscriptionService } from './transcription.service.js';
import { FakeTranscriptionProvider } from './fake.provider.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AudioRetentionService } from './audio-retention.service.js';
import type { ProviderCleanupService } from './provider-cleanup.service.js';
import type { TranscriptionInput } from './transcription.types.js';

vi.mock('../config/env.js', () => ({ env: () => ({ DELETE_AUDIO_AFTER_TRANSCRIPTION: true }) }));

describe('transcription persistence', () => {
  function setup(saved: object = {}) {
    const db = {
      answer: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ audioPath: 'a.webm', question: { keyTerms: ['list'] }, ...saved }),
        update: vi.fn().mockResolvedValue({}),
      },
      transcript: { upsert: vi.fn().mockResolvedValue({ id: 't1' }) },
      $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const audio = { filePath: vi.fn((p: string) => p), remove: vi.fn().mockResolvedValue(true) };
    const cleanup = { deleteHostedCopy: vi.fn().mockResolvedValue(true) };
    const provider = {
      transcribe: vi.fn(async (input: TranscriptionInput) => {
        await input.onJob?.('fake', 'fake');
        return new FakeTranscriptionProvider().transcribe();
      }),
    };
    const service = new TranscriptionService(
      db as unknown as PrismaService,
      provider,
      audio as unknown as AudioRetentionService,
      cleanup as unknown as ProviderCleanupService,
    );
    return { db, audio, cleanup, provider, service };
  }

  it('saves job, confidence and word timings before deleting successful audio', async () => {
    const s = setup();
    await s.service.transcribeAnswer('a');
    expect(s.db.answer.update).toHaveBeenCalledWith({
      where: { id: 'a' },
      data: { transcriptionJobId: 'fake', transcriptionModel: 'fake' },
    });
    expect(s.db.transcript.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          answerId: 'a',
          providerJobId: 'fake',
          confidence: 0.95,
          words: expect.any(Array),
        }),
      }),
    );
    expect(s.db.$transaction.mock.invocationCallOrder[0]).toBeLessThan(
      s.audio.remove.mock.invocationCallOrder[0],
    );
  });

  it('does not delete audio or save a transcript when the provider fails', async () => {
    const s = setup();
    s.provider.transcribe.mockRejectedValue(new Error('failure'));
    await expect(s.service.transcribeAnswer('a')).rejects.toThrow('failure');
    expect(s.audio.remove).not.toHaveBeenCalled();
    expect(s.db.transcript.upsert).not.toHaveBeenCalled();
    expect(s.cleanup.deleteHostedCopy).not.toHaveBeenCalled();
  });

  it("deletes the provider's hosted copy only after our transcript is saved", async () => {
    const s = setup();
    await s.service.transcribeAnswer('a');
    expect(s.cleanup.deleteHostedCopy).toHaveBeenCalledWith('t1', 'fake');
    expect(s.db.$transaction.mock.invocationCallOrder[0]).toBeLessThan(
      s.cleanup.deleteHostedCopy.mock.invocationCallOrder[0],
    );
  });

  it('reuses saved transcript without calling the provider', async () => {
    const s = setup({ transcript: { text: 'saved' }, audioPath: null });
    await s.service.transcribeAnswer('a');
    expect(s.provider.transcribe).not.toHaveBeenCalled();
  });

  it('resumes a provider job even if the local audio is gone', async () => {
    const s = setup({ audioPath: null, transcriptionJobId: 'job' });
    await s.service.transcribeAnswer('a');
    expect(s.provider.transcribe).toHaveBeenCalledWith(
      expect.objectContaining({ filePath: null, jobId: 'job' }),
    );
  });

  it('sends the question key terms plus spoken Big-O forms to the provider (#58)', async () => {
    const s = setup();
    await s.service.transcribeAnswer('a');
    const sent = s.provider.transcribe.mock.calls[0][0].keyTerms;
    expect(sent[0]).toBe('list');
    expect(sent).toContain('O of one');
    expect(sent.every((t: string) => t.split(/\s+/).length <= 6)).toBe(true);
  });

  it('also sends data structure names and more Big-O forms, without duplicates (#81)', async () => {
    const s = setup();
    await s.service.transcribeAnswer('a');
    const sent = s.provider.transcribe.mock.calls[0][0].keyTerms;
    expect(sent).toEqual(expect.arrayContaining(['linked list', 'O of m plus n']));
    expect(new Set(sent).size).toBe(sent.length);
  });
});
