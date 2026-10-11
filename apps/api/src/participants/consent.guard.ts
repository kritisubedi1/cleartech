import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { AuthedRequest } from '../auth/session.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { requireConsent } from './participant-codes.js';

// use after SessionGuard. guards run before multer saves the upload,
// so we never keep audio from someone who hasn't consented
@Injectable()
export class ConsentGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    requireConsent(user);
    return true;
  }
}
