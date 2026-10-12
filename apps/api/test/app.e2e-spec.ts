/**
 * End-to-end: requires a running Postgres with migrations + seed applied
 * (`npm run db:up && npm run db:migrate && npm run db:seed`) and USE_FAKE_PROVIDERS=true.
 * CI runs this against a Postgres service container.
 */
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CONSENT_VERSION } from '@cleartech/shared';
import { AppModule } from '../src/app.module.js';
import { MAILER, type Mailer } from '../src/auth/mailer.js';

const sentCodes: string[] = [];
const captureMailer: Mailer = {
  sendLoginCode: async (_to, code) => {
    sentCodes.push(code);
  },
};

describe('ClearTech flow (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(captureMailer)
      .compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(async () => app?.close());

  it('GET /health', () => request(app.getHttpServer()).get('/health').expect(200));

  it('student routes need a login', () => request(app.getHttpServer()).get('/questions').expect(401));

  it('record -> transcribe -> grade -> two-part report', async () => {
    const server = request.agent(app.getHttpServer()); // keeps the login cookie
    const email = `e2e.${Date.now()}@mun.ca`; // unique, so repeated runs don't hit the per-email limit
    await server.post('/auth/request-code').send({ email }).expect(200);
    await server.post('/auth/verify-code').send({ email, code: sentCodes.at(-1) }).expect(200);
    await server.post('/sessions').send({ track: 'DSA' }).expect(403); // no consent yet
    await server.post('/me/consent').send({ version: CONSENT_VERSION }).expect(200);
    const me = await server.get('/me').expect(200);
    expect(me.body.participantCode).toMatch(/^P\d+$/);

    const s = await server.post('/sessions').send({ track: 'DSA' }).expect(201);
    expect(s.body.questions.length).toBeGreaterThan(0);
    const q = s.body.questions[0];

    const up = await server
      .post(`/sessions/${s.body.sessionId}/questions/${q.id}/answers`)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'a.webm', contentType: 'audio/webm' })
      .expect(201);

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
});
