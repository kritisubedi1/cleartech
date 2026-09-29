/**
 * End-to-end: requires a running Postgres with migrations + seed applied
 * (`npm run db:up && npm run db:migrate && npm run db:seed`) and USE_FAKE_PROVIDERS=true.
 * CI runs this against a Postgres service container.
 */
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe('ClearTech flow (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(async () => app?.close());

  it('GET /health', () => request(app.getHttpServer()).get('/health').expect(200));

  it('record -> transcribe -> grade -> two-part report', async () => {
    const server = app.getHttpServer();
    const s = await request(server).post('/sessions').send({ participantCode: 'E2E01', track: 'DSA' }).expect(201);
    expect(s.body.questions.length).toBeGreaterThan(0);
    const q = s.body.questions[0];

    const up = await request(server)
      .post(`/sessions/${s.body.sessionId}/questions/${q.id}/answers`)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'a.webm', contentType: 'audio/webm' })
      .expect(201);

    let status = 'UPLOADED';
    for (let i = 0; i < 50 && !['COMPLETE', 'FAILED'].includes(status); i++) {
      await new Promise((r) => setTimeout(r, 100));
      status = (await request(server).get(`/answers/${up.body.answerId}/status`)).body.status;
    }
    expect(status).toBe('COMPLETE');

    const report = await request(server).get(`/answers/${up.body.answerId}/report`).expect(200);
    expect(report.body.content.maxScore).toBeGreaterThan(0);
    expect(report.body.delivery.fillerCount).toBeGreaterThan(0);
    expect(Object.keys(report.body.delivery).some((k) => /score/i.test(k))).toBe(false);
  });
});
