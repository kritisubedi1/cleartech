/**
 * End-to-end: requires a running Postgres with migrations + seed applied
 * (`npm run db:up && npm run db:migrate && npm run db:seed`) and USE_FAKE_PROVIDERS=true.
 * CI runs this against a Postgres service container.
 */
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { readdirSync } from 'node:fs';
import request from 'supertest';
import { CONSENT_VERSION } from '@cleartech/shared';
import { AppModule } from '../src/app.module.js';
import { MAILER, type Mailer } from '../src/auth/mailer.js';
import { env } from '../src/config/env.js';

const sentCodes: string[] = [];
const captureMailer: Mailer = {
  sendLoginCode: async (_to, code) => {
    sentCodes.push(code);
  },
};

// fake webm: right first bytes and big enough to not count as empty
const webm = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 1)]);
const audioFiles = () => {
  try {
    return readdirSync(env().AUDIO_STORAGE_DIR);
  } catch {
    return [];
  }
};

describe('ClearTech flow (e2e)', () => {
  let app: INestApplication;
  let n = 0;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(captureMailer)
      .compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(async () => app?.close());

  // logged in + consent done. new email each time so we don't hit the per-email limit
  async function student() {
    const agent = request.agent(app.getHttpServer());
    const email = `e2e.${Date.now()}.${++n}@mun.ca`;
    await agent.post('/auth/request-code').send({ email }).expect(200);
    await agent
      .post('/auth/verify-code')
      .send({ email, code: sentCodes.at(-1) })
      .expect(200);
    await agent.post('/me/consent').send({ version: CONSENT_VERSION }).expect(200);
    return agent;
  }

  async function newSession(agent: request.Agent) {
    const s = await agent.post('/sessions').send({ track: 'DSA' }).expect(201);
    return { sessionId: s.body.sessionId as string, questionId: s.body.questions[0].id as string };
  }

  const upload = (
    agent: request.Agent,
    sessionId: string,
    questionId: string,
    body = webm(),
    type = 'audio/webm',
  ) =>
    agent
      .post(`/sessions/${sessionId}/questions/${questionId}/answers`)
      .attach('audio', body, { filename: 'a.webm', contentType: type });

  it('GET /health', () => request(app.getHttpServer()).get('/health').expect(200));

  it('student routes need a login', () =>
    request(app.getHttpServer()).get('/questions').expect(401));

  it('record -> transcribe -> grade -> two-part report', async () => {
    const server = request.agent(app.getHttpServer());
    const email = `e2e.${Date.now()}@mun.ca`;
    await server.post('/auth/request-code').send({ email }).expect(200);
    await server
      .post('/auth/verify-code')
      .send({ email, code: sentCodes.at(-1) })
      .expect(200);
    await server.post('/sessions').send({ track: 'DSA' }).expect(403); // no consent yet
    await server.post('/me/consent').send({ version: CONSENT_VERSION }).expect(200);
    const me = await server.get('/me').expect(200);
    expect(me.body.participantCode).toMatch(/^P\d+$/);

    const { sessionId, questionId } = await newSession(server);
    const up = await upload(server, sessionId, questionId).expect(201);

    let status = 'UPLOADED';
    for (let i = 0; i < 50 && !['COMPLETE', 'FAILED'].includes(status); i++) {
      await new Promise((r) => setTimeout(r, 100));
      status = (await server.get(`/answers/${up.body.answerId}/status`)).body.status;
    }
    expect(status).toBe('COMPLETE');

    const report = await server.get(`/answers/${up.body.answerId}/report`).expect(200);
    expect(report.body.content.maxScore).toBeGreaterThan(0);
    expect(report.body.delivery.fillerCount).toBeGreaterThan(0);
    expect(Object.keys(report.body.delivery).some((k) => /score/i.test(k))).toBe(false);
  });

  // ---- CT-08 ----

  it("a student can't see or use someone else's session, answer or report", async () => {
    const owner = await student();
    const other = await student();
    const { sessionId, questionId } = await newSession(owner);
    const answerId = (await upload(owner, sessionId, questionId).expect(201)).body.answerId;

    for (const res of [
      await other.get(`/sessions/${sessionId}`),
      await other.post(`/sessions/${sessionId}/complete`),
      await other.get(`/answers/${answerId}/status`),
      await other.get(`/answers/${answerId}/report`),
      await upload(other, sessionId, questionId),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    await owner.get(`/sessions/${sessionId}`).expect(200);
  });

  it("can't answer a completed session", async () => {
    const s = await student();
    const { sessionId, questionId } = await newSession(s);
    await s.post(`/sessions/${sessionId}/complete`).expect(201);
    const res = await upload(s, sessionId, questionId).expect(409);
    expect(res.body.error.code).toBe('SESSION_NOT_IN_PROGRESS');
  });

  it('only one answer per question, even if sent twice at once', async () => {
    const s = await student();
    const { sessionId, questionId } = await newSession(s);
    const [a, b] = await Promise.all([
      upload(s, sessionId, questionId),
      upload(s, sessionId, questionId),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect((a.status === 409 ? a : b).body.error.code).toBe('ALREADY_ANSWERED');

    const again = await upload(s, sessionId, questionId).expect(409);
    expect(again.body.error.code).toBe('ALREADY_ANSWERED');
  });

  it('rejects bad audio and keeps no file from it', async () => {
    const s = await student();
    const { sessionId, questionId } = await newSession(s);
    const before = new Set(audioFiles());

    const tooBig = await upload(s, sessionId, questionId, Buffer.alloc(26 * 1024 * 1024, 1));
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    const empty = await upload(s, sessionId, questionId, Buffer.alloc(0));
    expect(empty.body.error.code).toBe('AUDIO_EMPTY');
    const broken = await upload(s, sessionId, questionId, Buffer.alloc(4096, 7));
    expect(broken.body.error.code).toBe('AUDIO_INVALID');
    const notAudio = await upload(s, sessionId, questionId, webm(), 'text/plain');
    expect(notAudio.status).toBe(415);

    for (const res of [tooBig, empty, broken, notAudio]) {
      expect(JSON.stringify(res.body)).not.toMatch(/stack|at \/|Error:/); // nothing from the server internals
    }
    const leftover = audioFiles().filter((f) => !before.has(f));
    expect(leftover).toEqual([]);

    // the bad tries shouldn't count as an answer
    await upload(s, sessionId, questionId).expect(201);
  });
});
