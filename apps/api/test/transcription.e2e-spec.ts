import { Test } from '@nestjs/testing';
import { AdminAnswerStatusResponseSchema } from '@cleartech/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PipelineService } from '../src/pipeline/pipeline.service.js';
import { AudioRetentionService } from '../src/transcription/audio-retention.service.js';
import {
  TRANSCRIPTION_PROVIDER,
  type TranscriptionInput,
} from '../src/transcription/transcription.types.js';
import { FakeTranscriptionProvider } from '../src/transcription/fake.provider.js';
import { TranscriptionError } from '../src/transcription/transcription-error.js';
import { CONTENT_GRADER } from '../src/content-grading/grading.types.js';
import { FakeGrader } from '../src/content-grading/fake.grader.js';
import { env } from '../src/config/env.js';
import { AnswersController } from '../src/answers/answers.controller.js';
import type { AuthedRequest } from '../src/auth/session.guard.js';

describe('transcription recovery with PostgreSQL and fake providers', () => {
  let app: INestApplication;
  let db: PrismaService;
  let pipeline: PipelineService;
  let audio: AudioRetentionService;
  let question: { id: string; rubricId: string };
  const provider = {
    transcribe: vi.fn(async (_input: TranscriptionInput) =>
      new FakeTranscriptionProvider().transcribe(),
    ),
  };
  const fakeGrader = new FakeGrader();
  const grader = {
    modelName: fakeGrader.modelName,
    grade: vi.fn(fakeGrader.grade.bind(fakeGrader)),
  };

  beforeAll(async () => {
    if (!env().USE_FAKE_TRANSCRIPTION || !env().USE_FAKE_GRADING)
      throw new Error('These tests require fake providers');
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TRANSCRIPTION_PROVIDER)
      .useValue(provider)
      .overrideProvider(CONTENT_GRADER)
      .useValue(grader)
      .compile();
    app = mod.createNestApplication({ logger: false });
    await app.init();
    db = app.get(PrismaService);
    pipeline = app.get(PipelineService);
    audio = app.get(AudioRetentionService);
    const q = await db.question.findFirstOrThrow({
      where: { track: 'DSA' },
      include: { rubrics: true },
    });
    question = { id: q.id, rubricId: q.rubrics[0].id };
  });
  afterAll(async () => app?.close());
  beforeEach(() => {
    provider.transcribe
      .mockReset()
      .mockImplementation(async () => new FakeTranscriptionProvider().transcribe());
    grader.grade.mockReset().mockImplementation(fakeGrader.grade.bind(fakeGrader));
  });

  async function answer() {
    const user = await db.user.create({ data: { participantCode: `TEST-${randomUUID()}` } });
    const session = await db.interviewSession.create({ data: { userId: user.id, track: 'DSA' } });
    const filename = `${randomUUID()}.webm`;
    await mkdir(env().AUDIO_STORAGE_DIR, { recursive: true });
    await writeFile(
      resolve(env().AUDIO_STORAGE_DIR, filename),
      Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 1)]),
    );
    return db.answer.create({
      data: {
        sessionId: session.id,
        questionId: question.id,
        rubricId: question.rubricId,
        audioPath: filename,
      },
    });
  }
  const retry = (id: string) =>
    request(app.getHttpServer())
      .post(`/admin/answers/${id}/retry`)
      .set('Authorization', `Bearer ${env().ADMIN_TOKEN}`);
  async function terminal(id: string) {
    await vi.waitFor(
      async () => {
        const a = await db.answer.findUniqueOrThrow({ where: { id } });
        expect(['COMPLETE', 'FAILED']).toContain(a.status);
      },
      { timeout: 10000 },
    );
    return db.answer.findUniqueOrThrow({
      where: { id },
      include: { transcript: true, contentGrade: true, deliveryMetrics: true },
    });
  }

  it.each(['TRANSCRIPTION_TIMEOUT', 'TRANSCRIPTION_UNAVAILABLE'] as const)(
    'recovers a %s answer through the protected HTTP endpoint',
    async (code) => {
      const a = await answer();
      provider.transcribe.mockRejectedValueOnce(new TranscriptionError(code, 'Safe failure'));
      await pipeline.process(a.id);
      const failed = await terminal(a.id);
      expect(failed.status).toBe('FAILED');
      expect(failed.audioExpiresAt).not.toBeNull();
      await expect(access(resolve(env().AUDIO_STORAGE_DIR, a.audioPath!))).resolves.toBeUndefined();
      await request(app.getHttpServer()).post(`/admin/answers/${a.id}/retry`).expect(401);
      await request(app.getHttpServer()).get(`/admin/answers/${a.id}/status`).expect(401);
      const status = await request(app.getHttpServer())
        .get(`/admin/answers/${a.id}/status`)
        .set('Authorization', `Bearer ${env().ADMIN_TOKEN}`)
        .expect(200);
      expect(AdminAnswerStatusResponseSchema.parse(status.body).errorCode).toBe(code);
      expect(status.body).not.toHaveProperty('errorMessage');
      await retry(a.id).expect(202);
      const result = await terminal(a.id);
      expect(result.status).toBe('COMPLETE');
      expect(result.transcript?.confidence).toBe(0.95);
      expect(result.transcript?.words).toBeInstanceOf(Array);
      expect(result.audioPath).toBeNull();
      expect(result.errorCode).toBeNull();
      await retry(a.id).expect(409);
    },
  );

  describe('student "Try again" (CT-17)', () => {
    const asUser = (userId: string) => ({ auth: { userId } }) as AuthedRequest;
    async function owner(sessionId: string) {
      return (await db.interviewSession.findUniqueOrThrow({ where: { id: sessionId } })).userId;
    }

    it('lets the student retry their own answer after a temporary failure', async () => {
      const a = await answer();
      provider.transcribe.mockRejectedValueOnce(
        new TranscriptionError('TRANSCRIPTION_TIMEOUT', 'Safe failure'),
      );
      await pipeline.process(a.id);
      expect((await terminal(a.id)).status).toBe('FAILED');

      const answers = app.get(AnswersController);
      const userId = await owner(a.sessionId);
      const status = await answers.status(a.id, asUser(userId));
      expect(status.canRetry).toBe(true);
      expect(status.error).toMatch(/Try again/);

      await expect(answers.retry(a.id, asUser(userId))).resolves.toMatchObject({
        status: 'UPLOADED',
      });
      expect((await terminal(a.id)).status).toBe('COMPLETE');
      expect((await answers.status(a.id, asUser(userId))).canRetry).toBe(false);
    });

    it("blocks retrying someone else's answer", async () => {
      const a = await answer();
      provider.transcribe.mockRejectedValueOnce(
        new TranscriptionError('TRANSCRIPTION_UNAVAILABLE', 'Safe failure'),
      );
      await pipeline.process(a.id);
      await terminal(a.id);
      const stranger = await db.user.create({ data: { participantCode: `TEST-${randomUUID()}` } });
      await expect(
        app.get(AnswersController).retry(a.id, asUser(stranger.id)),
      ).rejects.toMatchObject({ status: 403 });
      expect((await db.answer.findUniqueOrThrow({ where: { id: a.id } })).status).toBe('FAILED');
    });

    it('refuses a student retry when the failure is not temporary', async () => {
      const a = await answer();
      provider.transcribe.mockRejectedValueOnce(
        new TranscriptionError('TRANSCRIPTION_REJECTED', 'Bad audio'),
      );
      await pipeline.process(a.id);
      await terminal(a.id);
      const answers = app.get(AnswersController);
      const userId = await owner(a.sessionId);
      expect((await answers.status(a.id, asUser(userId))).canRetry).toBe(false);
      await expect(answers.retry(a.id, asUser(userId))).rejects.toMatchObject({ status: 409 });
      // the facilitator can still re-run it
      await retry(a.id).expect(202);
      expect((await terminal(a.id)).status).toBe('COMPLETE');
    });
  });

  it('resumes a saved provider job after a polling failure without requiring local audio', async () => {
    const a = await answer();
    provider.transcribe.mockImplementationOnce(async (input) => {
      await input.onJob!('existing-job', 'test-model');
      throw new TranscriptionError('TRANSCRIPTION_TIMEOUT', 'Deadline');
    });
    await pipeline.process(a.id);
    await audio.remove(a.id, a.audioPath!);
    await retry(a.id).expect(202);
    expect((await terminal(a.id)).status).toBe('COMPLETE');
    expect(provider.transcribe.mock.calls[1][0]).toMatchObject({
      jobId: 'existing-job',
      filePath: null,
    });
  });

  it('recovers a grading failure after audio deletion without re-transcribing or replacing delivery', async () => {
    const a = await answer();
    grader.grade.mockRejectedValueOnce(new Error('mock grading failure'));
    await pipeline.process(a.id);
    const failed = await terminal(a.id);
    expect(failed.errorCode).toBe('SCORING_FAILED');
    expect(failed.audioPath).toBeNull();
    const deliveryId = failed.deliveryMetrics!.id;
    await retry(a.id).expect(202);
    const result = await terminal(a.id);
    expect(result.status).toBe('COMPLETE');
    expect(result.deliveryMetrics!.id).toBe(deliveryId);
    expect(provider.transcribe).toHaveBeenCalledTimes(1);
  });

  it('allows only one concurrent retry and one provider invocation', async () => {
    const a = await answer();
    await db.answer.update({ where: { id: a.id }, data: { status: 'FAILED' } });
    let release!: () => void;
    provider.transcribe.mockImplementationOnce(async () => {
      await new Promise<void>((r) => {
        release = r;
      });
      return new FakeTranscriptionProvider().transcribe();
    });
    const responses = await Promise.all([retry(a.id), retry(a.id)]);
    expect(responses.map((r) => r.status).sort()).toEqual([202, 409]);
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    release();
    expect((await terminal(a.id)).status).toBe('COMPLETE');
    expect(provider.transcribe).toHaveBeenCalledTimes(1);
  });

  it('blocks retry of an old answer after a newer attempt, even if the newer one failed', async () => {
    const a = await answer();
    await db.answer.update({ where: { id: a.id }, data: { status: 'FAILED' } });
    await db.answer.create({
      data: {
        sessionId: a.sessionId,
        questionId: a.questionId,
        rubricId: a.rubricId,
        attempt: 2,
        status: 'FAILED',
      },
    });
    const response = await retry(a.id).expect(409);
    expect(response.body.error.code).toBe('ALREADY_ANSWERED');
    expect(provider.transcribe).not.toHaveBeenCalled();
  });

  it('serializes a replacement upload against retry of the old answer', async () => {
    const a = await answer();
    await db.answer.update({ where: { id: a.id }, data: { status: 'FAILED' } });
    const session = await db.interviewSession.findUniqueOrThrow({ where: { id: a.sessionId } });
    const filename = `${randomUUID()}.webm`;
    const path = resolve(env().AUDIO_STORAGE_DIR, filename);
    await writeFile(
      path,
      Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 1)]),
    );
    const uploads = app.get(AnswersController);
    const upload = uploads.upload(
      a.sessionId,
      a.questionId,
      { auth: { userId: session.userId } } as AuthedRequest,
      { path, filename, size: 4100, mimetype: 'audio/webm' } as Express.Multer.File,
    );
    const [uploaded, retried] = await Promise.allSettled([
      upload,
      retry(a.id).then((r) => r.status),
    ]);
    const uploadWon = uploaded.status === 'fulfilled';
    expect(retried.status).toBe('fulfilled');
    expect(retried.status === 'fulfilled' ? retried.value : null).toBe(uploadWon ? 409 : 202);
    const winner = uploadWon ? uploaded.value.answerId : a.id;
    expect((await terminal(winner)).status).toBe('COMPLETE');
    expect(
      await db.answer.count({ where: { sessionId: a.sessionId, status: { not: 'FAILED' } } }),
    ).toBe(1);
  });

  it('expires failed audio and reports that missing material cannot be retried', async () => {
    const a = await answer();
    await db.answer.update({
      where: { id: a.id },
      data: { status: 'FAILED', audioExpiresAt: new Date(0) },
    });
    await audio.cleanupExpired();
    expect((await db.answer.findUniqueOrThrow({ where: { id: a.id } })).audioPath).toBeNull();
    await expect(access(resolve(env().AUDIO_STORAGE_DIR, a.audioPath!))).rejects.toThrow();
    const response = await retry(a.id).expect(409);
    expect(response.body.error.code).toBe('AUDIO_REQUIRED');
    expect(provider.transcribe).not.toHaveBeenCalled();
  });

  it('does not delete an expired recording while its worker is active', async () => {
    const a = await answer();
    await db.answer.update({
      where: { id: a.id },
      data: { status: 'TRANSCRIBING', audioExpiresAt: new Date(0) },
    });
    await audio.cleanupExpired();
    await expect(access(resolve(env().AUDIO_STORAGE_DIR, a.audioPath!))).resolves.toBeUndefined();
    await db.answer.update({ where: { id: a.id }, data: { status: 'FAILED' } });
    await audio.cleanupExpired();
    expect((await db.answer.findUniqueOrThrow({ where: { id: a.id } })).audioPath).toBeNull();
  });
});
