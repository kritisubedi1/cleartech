import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { ApiException } from './api-exception.js';

/**
 * Token check for the /admin endpoints: `Authorization: Bearer <ADMIN_TOKEN>`.
 * Fine for a small closed pilot, but not real production login.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const header: string | undefined = ctx.switchToHttp().getRequest().headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
    const expected = env().ADMIN_TOKEN;
    const ok =
      token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    if (!ok) throw new ApiException(401, 'UNAUTHORIZED', 'A valid admin token is required');
    return true;
  }
}
