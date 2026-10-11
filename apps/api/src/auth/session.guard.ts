import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../common/api-exception.js';
import { AuthService, type AuthenticatedSession } from './auth.service.js';
import { readSessionToken } from './cookies.js';

export type AuthedRequest = Request & { auth?: AuthenticatedSession };

// Add @UseGuards(SessionGuard) to any controller that needs a logged-in student.
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const session = await this.auth.sessionFromToken(readSessionToken(req));
    if (!session) throw new ApiException(401, 'UNAUTHORIZED', 'Please log in to continue.');
    req.auth = session;
    return true;
  }
}
