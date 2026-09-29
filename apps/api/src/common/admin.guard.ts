import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Pilot-grade protection for grader/admin endpoints: `Authorization: Bearer <ADMIN_TOKEN>`.
 * Good enough for a closed 6-week pilot on a private network. Not production auth.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const header: string | undefined = ctx.switchToHttp().getRequest().headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
    const expected = env().ADMIN_TOKEN;
    const ok =
      token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    if (!ok) throw new UnauthorizedException();
    return true;
  }
}
