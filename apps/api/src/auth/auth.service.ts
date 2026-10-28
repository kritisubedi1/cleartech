import { Inject, Injectable, Logger } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { RateLimiter } from '../common/rate-limiter.js';
import { authSecret, env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  codeMatches,
  generateCode,
  hashCode,
  hashEmail,
  hashToken,
  newSessionToken,
} from './auth-crypto.js';
import { MAILER, type Mailer } from './mailer.js';
import { createParticipant } from '../participants/participant-codes.js';

export const CODE_TTL_MIN = 10;
export const MAX_CODES_PER_EMAIL = 3; // per CODE_REQUEST_WINDOW_MIN
export const CODE_REQUEST_WINDOW_MIN = 15;
export const MAX_WRONG_ATTEMPTS = 5; // per code, then the code stops working

const MIN = 60_000;
const INVALID_CODE = 'That code is wrong or has expired. Check your email or request a new code.';

export interface AuthenticatedSession {
  sessionId: string;
  accountId: string;
  // participant id for this login
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  private readonly log = new Logger('Auth');
  // per IP address, on top of the per-email limits stored in the database
  private readonly requestLimiter = new RateLimiter(20, CODE_REQUEST_WINDOW_MIN * MIN);
  private readonly verifyLimiter = new RateLimiter(30, CODE_REQUEST_WINDOW_MIN * MIN);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  /** `email` must already be validated as an @mun.ca address. */
  async requestCode(email: string, ip: string): Promise<{ expiresInSec: number }> {
    if (!this.requestLimiter.allow(ip)) throw tooMany();

    const emailHash = hashEmail(authSecret(), email);
    const now = new Date();
    const recent = await this.prisma.loginCode.count({
      where: {
        emailHash,
        createdAt: { gt: new Date(now.getTime() - CODE_REQUEST_WINDOW_MIN * MIN) },
      },
    });
    if (recent >= MAX_CODES_PER_EMAIL) throw tooMany();

    // housekeeping: drop codes and sessions older than a day
    const dayAgo = new Date(now.getTime() - 24 * 60 * MIN);
    await this.prisma.loginCode.deleteMany({ where: { createdAt: { lt: dayAgo } } });
    await this.prisma.authSession.deleteMany({ where: { expiresAt: { lt: now } } });

    // only the newest code works
    await this.prisma.loginCode.updateMany({
      where: { emailHash, usedAt: null },
      data: { usedAt: now },
    });

    const code = generateCode();
    await this.prisma.loginCode.create({
      data: {
        emailHash,
        codeHash: hashCode(authSecret(), emailHash, code),
        expiresAt: new Date(now.getTime() + CODE_TTL_MIN * MIN),
      },
    });

    try {
      await this.mailer.sendLoginCode(email, code, CODE_TTL_MIN);
    } catch (e) {
      // don't log the message, it can contain the email address
      this.log.error(
        `Sending login code failed (${e instanceof Error ? e.name : 'unknown error'})`,
      );
      throw new ApiException(
        503,
        'INTERNAL_ERROR',
        'We could not send the email right now. Try again, or ask the session facilitator for a participant code.',
      );
    }
    return { expiresInSec: CODE_TTL_MIN * 60 };
  }

  /** Returns the new session token (goes in the cookie, never stored) and its session. */
  async verifyCode(
    email: string,
    code: string,
    ip: string,
  ): Promise<{ token: string; session: AuthenticatedSession }> {
    if (!this.verifyLimiter.allow(ip)) throw tooMany();

    const secret = authSecret();
    const emailHash = hashEmail(secret, email);
    const now = new Date();
    const stored = await this.prisma.loginCode.findFirst({
      where: {
        emailHash,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: MAX_WRONG_ATTEMPTS },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!stored) throw invalidCode();

    if (!codeMatches(secret, emailHash, code, stored.codeHash)) {
      // increment in the database so parallel guesses can't share one attempt
      const after = await this.prisma.loginCode.update({
        where: { id: stored.id },
        data: { attempts: { increment: 1 } },
      });
      if (after.attempts >= MAX_WRONG_ATTEMPTS) {
        await this.prisma.loginCode.update({ where: { id: stored.id }, data: { usedAt: now } });
      }
      throw invalidCode();
    }

    // updateMany with usedAt: null makes sure two requests can't both use the same code
    const consumed = await this.prisma.loginCode.updateMany({
      where: { id: stored.id, usedAt: null },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) throw invalidCode();

    const account = await this.prisma.loginAccount.upsert({
      where: { emailHash },
      create: { emailHash, lastLoginAt: now },
      update: { lastLoginAt: now },
    });
    const userId = account.userId ?? (await this.linkParticipant(account.id));

    const token = newSessionToken();
    const expiresAt = new Date(now.getTime() + env().AUTH_SESSION_HOURS * 60 * MIN);
    const s = await this.prisma.authSession.create({
      data: { tokenHash: hashToken(token), accountId: account.id, expiresAt },
    });
    return { token, session: { sessionId: s.id, accountId: account.id, userId, expiresAt } };
  }

  async sessionFromToken(token: string | null): Promise<AuthenticatedSession | null> {
    if (!token) return null;
    const s = await this.prisma.authSession.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { account: { select: { userId: true } } },
    });
    if (!s) return null;
    if (s.expiresAt <= new Date()) {
      await this.prisma.authSession.deleteMany({ where: { id: s.id } });
      return null;
    }
    const userId = s.account.userId ?? (await this.linkParticipant(s.accountId));
    return { sessionId: s.id, accountId: s.accountId, userId, expiresAt: s.expiresAt };
  }

  // first login -> create a participant with an anonymous code
  private async linkParticipant(accountId: string): Promise<string> {
    const user = await createParticipant(this.prisma);
    await this.prisma.loginAccount.update({ where: { id: accountId }, data: { userId: user.id } });
    return user.id;
  }

  async logout(token: string | null): Promise<void> {
    if (token) await this.prisma.authSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}

function invalidCode() {
  return new ApiException(400, 'INVALID_LOGIN_CODE', INVALID_CODE);
}

function tooMany() {
  return new ApiException(
    429,
    'RATE_LIMITED',
    'Too many attempts. Please wait 15 minutes and try again.',
  );
}
