import { PipelineService } from './pipeline.service.js';
import { TranscriptionError } from '../transcription/transcription-error.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { TranscriptionService } from '../transcription/transcription.service.js';
import type { ContentGradingService } from '../content-grading/content-grading.service.js';
import type { DeliveryService } from '../delivery/delivery.service.js';

vi.mock('../config/env.js', () => ({ env: () => ({ FAILED_AUDIO_RETENTION_HOURS: 24 }) }));

function setup(saved: object = {}) {
  const answer = {
    findUniqueOrThrow: vi
      .fn()
      .mockResolvedValue({
        status: 'UPLOADED',
        transcript: null,
        contentGrade: null,
        deliveryMetrics: null,
        ...saved,
      }),
    update: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const db = {
    answer,
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => fn({ answer })),
  };
  const transcription = { transcribeAnswer: vi.fn().mockResolvedValue(undefined) };
  const content = { gradeAnswer: vi.fn().mockResolvedValue(undefined) };
  const delivery = { scoreAnswer: vi.fn().mockResolvedValue(undefined) };
  const service = new PipelineService(
    db as unknown as PrismaService,
    transcription as unknown as TranscriptionService,
    content as unknown as ContentGradingService,
    delivery as unknown as DeliveryService,
  );
  return { service, answer, transcription, content, delivery };
}

describe('pipeline recovery', () => {
  it('transcribes and runs both independent branches on first processing', async () => {
    const s = setup();
    await s.service.process('a');
    expect(s.transcription.transcribeAnswer).toHaveBeenCalledWith('a');
    expect(s.content.gradeAnswer).toHaveBeenCalledWith('a');
    expect(s.delivery.scoreAnswer).toHaveBeenCalledWith('a');
    expect(s.answer.update).toHaveBeenLastCalledWith({
      where: { id: 'a' },
      data: { status: 'COMPLETE', errorMessage: null, errorCode: null },
    });
  });

  it('resumes feedback from saved transcript without audio or regrading a successful branch', async () => {
    const s = setup({ transcript: { text: 'saved' }, contentGrade: { id: 'grade' } });
    await s.service.process('a');
    expect(s.transcription.transcribeAnswer).not.toHaveBeenCalled();
    expect(s.content.gradeAnswer).not.toHaveBeenCalled();
    expect(s.delivery.scoreAnswer).toHaveBeenCalledWith('a');
  });

  it.each(['TRANSCRIPTION_TIMEOUT', 'TRANSCRIPTION_UNAVAILABLE'] as const)(
    'stores safe %s and retains failed audio with a fixed expiry',
    async (code) => {
      const s = setup();
      s.transcription.transcribeAnswer.mockRejectedValue(
        new TranscriptionError(code, 'Controlled failure'),
      );
      await s.service.process('a');
      expect(s.answer.update).toHaveBeenLastCalledWith({
        where: { id: 'a' },
        data: { status: 'FAILED', errorCode: code, errorMessage: 'Controlled failure' },
      });
      expect(s.answer.updateMany).toHaveBeenCalledWith({
        where: { id: 'a', audioPath: { not: null }, audioExpiresAt: null },
        data: { audioExpiresAt: expect.any(Date) },
      });
      expect(s.content.gradeAnswer).not.toHaveBeenCalled();
    },
  );

  it('waits for both scoring branches to settle before marking failed (safe to retry)', async () => {
    const s = setup({ transcript: {} });
    s.content.gradeAnswer.mockRejectedValue(new Error('secret response'));
    let finish!: () => void;
    s.delivery.scoreAnswer.mockImplementation(
      () =>
        new Promise<void>((r) => {
          finish = r;
        }),
    );
    const work = s.service.process('a');
    await vi.waitFor(() => expect(s.delivery.scoreAnswer).toHaveBeenCalled());
    expect(s.answer.update.mock.calls.some(([arg]) => arg.data.status === 'FAILED')).toBe(false);
    finish();
    await work;
    expect(s.answer.update).toHaveBeenLastCalledWith({
      where: { id: 'a' },
      data: {
        status: 'FAILED',
        errorCode: 'SCORING_FAILED',
        errorMessage: 'Answer processing failed',
      },
    });
  });

  it('does not start a second in-process worker for the same answer', async () => {
    const s = setup();
    let finish!: () => void;
    s.transcription.transcribeAnswer.mockImplementation(
      () =>
        new Promise<void>((r) => {
          finish = r;
        }),
    );
    const first = s.service.process('a');
    await vi.waitFor(() => expect(s.transcription.transcribeAnswer).toHaveBeenCalled());
    await s.service.process('a');
    expect(s.transcription.transcribeAnswer).toHaveBeenCalledTimes(1);
    finish();
    await first;
  });

  it('makes interrupted jobs recoverable on a single-process API restart', async () => {
    const s = setup();
    await s.service.onModuleInit();
    expect(s.answer.updateMany).toHaveBeenCalledWith({
      where: { status: { in: ['UPLOADED', 'TRANSCRIBING', 'TRANSCRIBED', 'SCORING'] } },
      data: {
        status: 'FAILED',
        errorCode: 'PROCESS_INTERRUPTED',
        errorMessage: 'API process restarted',
      },
    });
  });
});
