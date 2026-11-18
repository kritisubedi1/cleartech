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
import { ConsoleController } from './console.controller.js';
import { ResultsController } from './results.controller.js';
import { ResultsGuard } from './results.guard.js';

process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

// Every admin page, including the CSV downloads. Graders must not reach any of them,
// because Results shows AI scores and they are still grading blind.
const ADMIN_ROUTES = [
  '/results/summary',
  '/console/overview',
  '/console/participants',
  '/console/questions',
  '/console/export/criterion-scores.csv',
  '/console/export/answers.csv',
  '/console/export/delivery.csv',
];

describe('admin pages access (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  const sent: string[] = [];
  const mailer: Mailer = { sendLoginCode: async (_to, code) => void sent.push(code) };

  beforeEach(async () => {
    db = fakeAuthPrisma();
    // just enough data access for the two pages the admin test opens
    Object.assign(db, {
      answer: { findMany: async () => [] },
      question: { findMany: async () => [] },
    });
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
      controllers: [ResultsController, ConsoleController],
      providers: [ResultsGuard, { provide: APP_FILTER, useClass: AllExceptionsFilter }],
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

  async function login(email: string, role?: 'GRADER' | 'ADMIN') {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email }).expect(200);
    await agent
      .post('/auth/verify-code')
      .send({ email, code: sent.at(-1) })
      .expect(200);
    if (role) db.users.at(-1)!.role = role;
    return agent;
  }

  it('needs a login', async () => {
    for (const path of ADMIN_ROUTES) await request(app.getHttpServer()).get(path).expect(401);
  });

  it('turns students away from every admin page', async () => {
    const student = await login('student@mun.ca');
    for (const path of ADMIN_ROUTES) {
      const res = await student.get(path).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('turns graders away from every admin page, so they never see AI scores', async () => {
    const grader = await login('grader@mun.ca', 'GRADER');
    for (const path of ADMIN_ROUTES) await grader.get(path).expect(403);
  });

  it('lets the admin in', async () => {
    const admin = await login('admin@mun.ca', 'ADMIN');
    const results = await admin.get('/results/summary').expect(200);
    expect(results.body.counts.fullyGraded).toBe(0);
    const questions = await admin.get('/console/questions').expect(200);
    expect(questions.body).toEqual([]);
  });
});
