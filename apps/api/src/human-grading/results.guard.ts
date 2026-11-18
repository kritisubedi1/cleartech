import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { AuthedRequest } from '../auth/session.guard.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Use after SessionGuard. Only ADMIN accounts get through. Graders are turned away on purpose:
 * this page shows AI scores, and graders must not see those while they are still grading.
 */
@Injectable()
export class ResultsGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: req.auth!.userId },
      select: { role: true },
    });
    if (user.role !== 'ADMIN')
      throw new ApiException(403, 'FORBIDDEN', 'This page is only for the research team admin.');
    return true;
  }
}
