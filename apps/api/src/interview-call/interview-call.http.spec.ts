import type { INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CONSENT_VERSION,
  FollowUpQuestionResponseSchema,
  FollowUpReplyResponseSchema,
} from '@cleartech/shared';
import { AuthModule } from '../auth/auth.module.js';
import { fakeAuthPrisma } from '../auth/fake-auth-prisma.js';
import { MAILER, type Mailer } from '../auth/mailer.js';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  TRANSCRIPTION_PROVIDER,
  type TranscriptionProvider,
} from '../transcription/transcription.types.js';
import {
  FOLLOW_UP_COACH,
  type FollowUpCoach,
  type FollowUpInput,
  type ReactionInput,
} from './follow-up.types.js';
import { InterviewCallController, InterviewCallEnabledGuard } from './interview-call.controller.js';

const audioDir = mkdtempSync(join(tmpdir(), 'ct-followup-'));
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';
process.env.AUDIO_STORAGE_DIR = audioDir;

// switch the feature on and off per test without touching the cached env
let callOn = true;
vi.mock('../config/env.js', async (orig) => {
  const real = await orig<typeof import('../config/env.js')>();
  return { ...real, env: () => ({ ...real.env(), INTERVIEW_CALL: callOn }) };
});

const webm = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 1)]);

describe('interview call follow-ups (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  const sent: string[] = [];
  const mailer: Mailer = { sendLoginCode: async (_to, code) => void sent.push(code) };
  const asked: FollowUpInput[] = [];
  const reacted: ReactionInput[] = [];
  const coach: FollowUpCoach = {
    ask: async (input) => {
      asked.push(input);
      return 'Why does BFS need a queue?';
    },
    react: async (input) => {
      reacted.push(input);
      return 'Nice, that is right.';
    },
  };
  const deleted: string[] = [];
  const transcriber: TranscriptionProvider = {
    transcribe: async () => ({
      providerJobId: 'job-1',
      text: 'because it visits nodes level by level',
      words: [],
      confidence: 0.9,
      durationMs: 2000,
    }),
    deleteJob: async (id) => void deleted.push(id),
  };
  let answer: Record<string, unknown>;

  beforeEach(async () => {
    callOn = true;
    asked.length = 0;
    reacted.length = 0;
    deleted.length = 0;
    db = fakeAuthPrisma();
    answer = {
      id: 'a1',
      status: 'COMPLETE',
      session: { userId: 'nobody' },
      question: { prompt: 'Explain BFS vs DFS.', keyTerms: ['BFS'] },
      transcript: { text: 'BFS goes wide and DFS goes deep.' },
      contentGrade: {
        scores: [
          {
            pointsAwarded: 2,
            criterion: { points: 2, sortOrder: 0, description: 'Says what BFS does' },
          },
          {
            pointsAwarded: 0,
            criterion: { points: 2, sortOrder: 1, description: 'BFS uses a queue' },
          },
        ],
      },
    };
    Object.assign(db, { answer: { findUnique: async () => answer } });
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
      controllers: [InterviewCallController],
      providers: [
        InterviewCallEnabledGuard,
        { provide: FOLLOW_UP_COACH, useValue: coach },
        { provide: TRANSCRIPTION_PROVIDER, useValue: transcriber },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(db)
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = mod.createNestApplication({ logger: false });
    await app.init();
  });
  afterEach(async () => app?.close());

  async function student(consented = true) {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email: 'student@mun.ca' }).expect(200);
    await agent
      .post('/auth/verify-code')
      .send({ email: 'student@mun.ca', code: sent.at(-1) })
      .expect(200);
    const user = db.users.at(-1)!;
    if (consented)
      Object.assign(user, { consentVersion: CONSENT_VERSION, consentGivenAt: new Date() });
    answer.session = { userId: user.id };
    return agent;
  }

  it('is hidden when the feature is off, even for the owner', async () => {
    const s = await student();
    callOn = false;
    await s.post('/answers/a1/follow-up').expect(404);
    await s
      .post('/answers/a1/follow-up/reply')
      .field('followUp', 'Why?')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(404);
    expect(
      readdirSync(audioDir, { recursive: true }).filter((f) => String(f).endsWith('.webm')),
    ).toEqual([]);
  });

  it('needs a login and consent', async () => {
    await request(app.getHttpServer()).post('/answers/a1/follow-up').expect(401);
    const s = await student(false);
    const res = await s.post('/answers/a1/follow-up').expect(403);
    expect(res.body.error.code).toBe('CONSENT_REQUIRED');
  });

  it("won't ask about someone else's answer", async () => {
    const s = await student();
    answer.session = { userId: 'someone-else' };
    await s.post('/answers/a1/follow-up').expect(403);
  });

  it('waits until the answer is graded', async () => {
    const s = await student();
    answer.status = 'SCORING';
    const res = await s.post('/answers/a1/follow-up').expect(409);
    expect(res.body.error.code).toBe('REPORT_NOT_READY');
  });

  it('asks a follow-up about the points the student missed', async () => {
    const s = await student();
    const res = await s.post('/answers/a1/follow-up').expect(200);
    expect(FollowUpQuestionResponseSchema.parse(res.body).question).toBe(
      'Why does BFS need a queue?',
    );
    expect(asked[0].missedPoints).toEqual(['BFS uses a queue']);
    expect(asked[0].transcript).toBe('BFS goes wide and DFS goes deep.');
    expect(asked[0].style).toBe('friendly'); // no body means friendly
  });

  it('passes the chosen style on, and rejects unknown ones', async () => {
    const s = await student();
    await s.post('/answers/a1/follow-up').send({ style: 'tough' }).expect(200);
    expect(asked[0].style).toBe('tough');
    const bad = await s.post('/answers/a1/follow-up').send({ style: 'mean' }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('reacts to the spoken reply, then deletes the audio and the provider copy', async () => {
    const s = await student();
    const res = await s
      .post('/answers/a1/follow-up/reply')
      .field('followUp', 'Why does BFS need a queue?')
      .field('style', 'neutral')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(200);
    expect(FollowUpReplyResponseSchema.parse(res.body)).toEqual({
      transcript: 'because it visits nodes level by level',
      reaction: 'Nice, that is right.',
    });
    expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
    expect(deleted).toEqual(['job-1']);
    expect(reacted[0].style).toBe('neutral');
  });

  it('deletes the audio even when the reply is rejected', async () => {
    const s = await student();
    answer.status = 'FAILED';
    await s
      .post('/answers/a1/follow-up/reply')
      .field('followUp', 'Why?')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(409);
    expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
  });

  it('needs the follow-up question with the reply', async () => {
    const s = await student();
    await s
      .post('/answers/a1/follow-up/reply')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(400);
  });
});
