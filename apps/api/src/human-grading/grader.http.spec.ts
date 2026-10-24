import type { INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module.js';
import { fakeAuthPrisma } from '../auth/fake-auth-prisma.js';
import { MAILER, type Mailer } from '../auth/mailer.js';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GraderController } from './grader.controller.js';
import { GraderGuard } from './grader.guard.js';
import { HumanGradingService } from './human-grading.service.js';

process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

describe('evaluator screen access (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  const sent: string[] = [];
  const mailer: Mailer = { sendLoginCode: async (_to, code) => void sent.push(code) };
  const calls: Array<{ method: string; graderId: string; body?: unknown }> = [];
  const grading = {
    queue: async (graderId: string) => {
      calls.push({ method: 'queue', graderId });
      return { graded: 0, remaining: 0, items: [] };
    },
    grade: async (graderId: string, _id: string, body: unknown) => {
      calls.push({ method: 'grade', graderId, body });
      return { id: 'g1', totalScore: 2 };
    },
  };

  beforeEach(async () => {
    db = fakeAuthPrisma();
    calls.length = 0;
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
      controllers: [GraderController],
      providers: [
        GraderGuard,
        { provide: HumanGradingService, useValue: grading },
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

  async function login(email: string) {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email }).expect(200);
    await agent.post('/auth/verify-code').send({ email, code: sent.at(-1) }).expect(200);
    return agent;
  }

  it('needs a login', async () => {
    await request(app.getHttpServer()).get('/grader/queue').expect(401);
  });

  it('turns students away', async () => {
    const student = await login('student@mun.ca');
    const res = await student.get('/grader/queue').expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(calls).toHaveLength(0);
  });

  it('lets evaluators in and always grades as the logged-in evaluator', async () => {
    const grader = await login('grader@mun.ca');
    const me = db.users.at(-1)!;
    me.role = 'GRADER';

    await grader.get('/grader/queue').expect(200);
    await grader
      .post('/grader/answers/a1/grade')
      // a graderId in the body is ignored: it isn't part of the request schema
      .send({ graderId: 'someone-else', scores: [{ criterionKey: 'k', pointsAwarded: 2 }] })
      .expect(201);

    expect(calls.map((c) => c.graderId)).toEqual([me.id, me.id]);
    expect(calls[1].body).not.toHaveProperty('graderId');
  });

  it('rejects scores that are not whole or half points', async () => {
    const grader = await login('grader2@mun.ca');
    db.users.at(-1)!.role = 'GRADER';
    const res = await grader
      .post('/grader/answers/a1/grade')
      .send({ scores: [{ criterionKey: 'k', pointsAwarded: 1.3 }] })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });
});
