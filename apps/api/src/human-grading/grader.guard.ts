import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { AuthedRequest } from '../auth/session.guard.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Use after SessionGuard. Only evaluators (GRADER or ADMIN accounts) get through.
 * Students who log in normally are PARTICIPANT and are turned away.
 */
@Injectable()
export class GraderGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: req.auth!.userId },
      select: { role: true },
    });
    if (user.role !== 'GRADER' && user.role !== 'ADMIN')
      throw new ApiException(403, 'FORBIDDEN', 'This page is only for evaluators.');
    return true;
  }
}
