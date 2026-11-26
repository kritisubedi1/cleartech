import type { INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ProgressResponseSchema } from '@cleartech/shared';
import { AuthModule } from '../auth/auth.module.js';
import { fakeAuthPrisma } from '../auth/fake-auth-prisma.js';
import { MAILER, type Mailer } from '../auth/mailer.js';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ParticipantsModule } from './participants.module.js';

process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

describe('GET /me/progress (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  const sent: string[] = [];
  const mailer: Mailer = { sendLoginCode: async (_to, code) => void sent.push(code) };
  const queries: { where: unknown }[] = [];

  beforeEach(async () => {
    queries.length = 0;
    db = fakeAuthPrisma();
    Object.assign(db, {
      answer: {
        findMany: async (q: { where: unknown }) => {
          queries.push(q);
          return [
            {
              id: 'a1',
              updatedAt: new Date('2026-11-24T10:00:00Z'),
              question: { title: 'BFS vs DFS', track: 'DSA' },
              contentGrade: { totalScore: 3, maxScore: 4 },
              deliveryMetrics: { wordsPerMinute: 128.2 },
            },
          ];
        },
      },
      interviewSession: { count: async () => 1 },
    });
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, ParticipantsModule],
      providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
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

  it('needs a login', async () => {
    await request(app.getHttpServer()).get('/me/progress').expect(401);
  });

  it("only looks at the student's own finished answers", async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email: 'student@mun.ca' }).expect(200);
    await agent
      .post('/auth/verify-code')
      .send({ email: 'student@mun.ca', code: sent.at(-1) })
      .expect(200);
    const me = db.users.at(-1)!;

    const res = await agent.get('/me/progress').expect(200);
    const body = ProgressResponseSchema.parse(res.body);
    expect(body.answers[0]).toMatchObject({ percent: 75, wordsPerMinute: 128 });
    expect(body.averagePercent).toBe(75);
    expect(queries[0].where).toMatchObject({ status: 'COMPLETE', session: { userId: me.id } });
  });
});
