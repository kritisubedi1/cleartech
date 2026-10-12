import { Controller, Post, UseGuards, type INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { CONSENT_VERSION } from '@cleartech/shared';
import { AuthModule } from '../auth/auth.module.js';
import { fakeAuthPrisma } from '../auth/fake-auth-prisma.js';
import { MAILER, type Mailer } from '../auth/mailer.js';
import { SessionGuard } from '../auth/session.guard.js';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ConsentGuard } from './consent.guard.js';
import { nextParticipantCode } from './participant-codes.js';
import { ParticipantsModule } from './participants.module.js';

process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

// stands in for "start an interview"
@Controller('interview')
@UseGuards(SessionGuard)
class InterviewController {
  @Post()
  @UseGuards(ConsentGuard)
  start() {
    return { ok: true };
  }
}

describe('nextParticipantCode', () => {
  it('starts at P01 and counts up', () => {
    expect(nextParticipantCode([])).toBe('P01');
    expect(nextParticipantCode(['P01', 'P09', null, 'E2E01'])).toBe('P10');
    expect(nextParticipantCode(['P99'])).toBe('P100');
  });
});

describe('participant codes and consent (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  const sent: string[] = [];
  const mailer: Mailer = { sendLoginCode: async (_to, code) => void sent.push(code) };

  beforeEach(async () => {
    db = fakeAuthPrisma();
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, ParticipantsModule],
      controllers: [InterviewController],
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

  async function login(email: string) {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email }).expect(200);
    await agent
      .post('/auth/verify-code')
      .send({ email, code: sent.at(-1) })
      .expect(200);
    return agent;
  }

  it('gives each new student the next participant code, and keeps it on later logins', async () => {
    const first = await login('first@mun.ca');
    const second = await login('second@mun.ca');
    expect((await first.get('/me').expect(200)).body.participantCode).toBe('P01');
    expect((await second.get('/me').expect(200)).body.participantCode).toBe('P02');

    const again = await login('first@mun.ca');
    expect((await again.get('/me').expect(200)).body.participantCode).toBe('P01');
    expect(db.users).toHaveLength(2);
  });

  it('blocks interviews until consent is accepted', async () => {
    const agent = await login('student@mun.ca');
    expect((await agent.get('/me')).body.consentRequired).toBe(true);

    const blocked = await agent.post('/interview').expect(403);
    expect(blocked.body.error.code).toBe('CONSENT_REQUIRED');

    const res = await agent.post('/me/consent').send({ version: CONSENT_VERSION }).expect(200);
    expect(res.body.consentRequired).toBe(false);
    expect(res.body.consentVersion).toBe(CONSENT_VERSION);
    expect(res.body.consentGivenAt).toBeTruthy();

    await agent.post('/interview').expect(201);
  });

  it('rejects consent for an old version of the form', async () => {
    const agent = await login('student@mun.ca');
    await agent.post('/me/consent').send({ version: 'old-version' }).expect(400);
  });

  it('asks again when the consent form changes', async () => {
    const agent = await login('student@mun.ca');
    await agent.post('/me/consent').send({ version: CONSENT_VERSION }).expect(200);
    db.users[0].consentVersion = '2025-old';
    expect((await agent.get('/me')).body.consentRequired).toBe(true);
    await agent.post('/interview').expect(403);
  });

  it('research users hold only the participant code, never the email', async () => {
    await login('private.person@mun.ca');
    const research = JSON.stringify(db.users);
    expect(research).not.toContain('private');
    expect(research).not.toContain('emailHash');
    expect(db.accounts[0].userId).toBe(db.users[0].id); // the link is on the login side only
  });

  it('/me needs a login', async () => {
    await request(app.getHttpServer()).get('/me').expect(401);
  });
});
