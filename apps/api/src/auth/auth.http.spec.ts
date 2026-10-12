import { Controller, Get, UseGuards, type INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthModule } from './auth.module.js';
import { MAX_CODES_PER_EMAIL, MAX_WRONG_ATTEMPTS } from './auth.service.js';
import { fakeAuthPrisma } from './fake-auth-prisma.js';
import { MAILER, type Mailer } from './mailer.js';
import { SessionGuard } from './session.guard.js';

process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

@Controller('protected')
@UseGuards(SessionGuard)
class ProtectedController {
  @Get()
  get() {
    return { ok: true };
  }
}

class CapturingMailer implements Mailer {
  sent: Array<{ to: string; code: string }> = [];
  async sendLoginCode(to: string, code: string) {
    this.sent.push({ to, code });
  }
  last() {
    return this.sent[this.sent.length - 1].code;
  }
}

describe('MUN email login (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  let mail: CapturingMailer;
  const email = 'student@mun.ca';

  beforeEach(async () => {
    db = fakeAuthPrisma();
    mail = new CapturingMailer();
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
      controllers: [ProtectedController],
      providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
    })
      .overrideProvider(PrismaService)
      .useValue(db)
      .overrideProvider(MAILER)
      .useValue(mail)
      .compile();
    app = mod.createNestApplication({ logger: false });
    await app.init();
  });
  afterEach(async () => app?.close());

  const http = () => request(app.getHttpServer());
  const requestCode = (e = email) => http().post('/auth/request-code').send({ email: e });

  it('protected routes return 401 without a session', async () => {
    const res = await http().get('/protected').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects non-MUN emails', async () => {
    const res = await requestCode('someone@gmail.com').expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(mail.sent).toHaveLength(0);
  });

  it('logs in with the right code, then logs out', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email: 'Student@MUN.ca' }).expect(200);
    const res = await agent
      .post('/auth/verify-code')
      .send({ email, code: mail.last() })
      .expect(200);

    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/ct_session=/);
    expect(cookie).toMatch(/HttpOnly/i);

    await agent.get('/protected').expect(200);
    await agent.get('/auth/me').expect(200);
    await agent.post('/auth/logout').expect(200);
    await agent.get('/protected').expect(401);
  });

  it('refuses a wrong code', async () => {
    await requestCode().expect(200);
    const wrong = mail.last() === '000000' ? '111111' : '000000';
    const res = await http().post('/auth/verify-code').send({ email, code: wrong }).expect(400);
    expect(res.body.error.code).toBe('INVALID_LOGIN_CODE');
  });

  it('refuses an expired code', async () => {
    await requestCode().expect(200);
    db.codes[0].expiresAt = new Date(Date.now() - 1000);
    await http().post('/auth/verify-code').send({ email, code: mail.last() }).expect(400);
  });

  it('a code can only be used once', async () => {
    await requestCode().expect(200);
    const code = mail.last();
    await http().post('/auth/verify-code').send({ email, code }).expect(200);
    await http().post('/auth/verify-code').send({ email, code }).expect(400);
  });

  it(`locks the code after ${MAX_WRONG_ATTEMPTS} wrong attempts`, async () => {
    await requestCode().expect(200);
    const right = mail.last();
    const wrong = right === '000000' ? '111111' : '000000';
    for (let i = 0; i < MAX_WRONG_ATTEMPTS; i++)
      await http().post('/auth/verify-code').send({ email, code: wrong }).expect(400);
    await http().post('/auth/verify-code').send({ email, code: right }).expect(400);
  });

  it('only the newest code works', async () => {
    await requestCode().expect(200);
    const first = mail.last();
    await requestCode().expect(200);
    if (first !== mail.last())
      await http().post('/auth/verify-code').send({ email, code: first }).expect(400);
    await http().post('/auth/verify-code').send({ email, code: mail.last() }).expect(200);
  });

  it(`limits code requests to ${MAX_CODES_PER_EMAIL} per email`, async () => {
    for (let i = 0; i < MAX_CODES_PER_EMAIL; i++) await requestCode().expect(200);
    const res = await requestCode().expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it("gives the same answer for new and returning emails (doesn't reveal accounts)", async () => {
    await requestCode().expect(200);
    await http().post('/auth/verify-code').send({ email, code: mail.last() }).expect(200);
    const returning = await requestCode().expect(200);
    const brandNew = await requestCode('new.person@mun.ca').expect(200);
    expect(returning.body).toEqual(brandNew.body);
  });

  it('never stores the email address, the code or the session token', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email }).expect(200);
    const code = mail.last();
    const res = await agent.post('/auth/verify-code').send({ email, code }).expect(200);
    const token = /ct_session=([^;]+)/.exec(String(res.headers['set-cookie']))![1];
    const stored = JSON.stringify({ c: db.codes, a: db.accounts, s: db.sessions });
    expect(stored).not.toContain('student');
    expect(stored).not.toContain(code);
    expect(stored).not.toContain(decodeURIComponent(token));
  });

  it('cleans up old codes and expired sessions', async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);
    db.codes.push({
      id: 'old',
      emailHash: 'x',
      codeHash: 'x',
      usedAt: null,
      createdAt: twoDaysAgo,
    });
    db.sessions.push({
      id: 'gone',
      tokenHash: 'y',
      accountId: 'a',
      expiresAt: new Date(Date.now() - 1000),
    });
    await requestCode().expect(200);
    expect(db.codes.some((c) => c.id === 'old')).toBe(false);
    expect(db.sessions.some((s) => s.id === 'gone')).toBe(false);
  });

  it('an expired session is refused', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email }).expect(200);
    await agent.post('/auth/verify-code').send({ email, code: mail.last() }).expect(200);
    db.sessions[0].expiresAt = new Date(Date.now() - 1000);
    await agent.get('/protected').expect(401);
  });
});
