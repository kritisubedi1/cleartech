import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import {
  CONSENT_VERSION,
  ConsentRequestSchema,
  type ConsentRequest,
  type ProfileResponse,
} from '@cleartech/shared';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hasCurrentConsent } from './participant-codes.js';

@Controller('me')
@UseGuards(SessionGuard)
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async profile(@Req() req: AuthedRequest): Promise<ProfileResponse> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    return toProfile(u);
  }

  @Post('consent')
  @HttpCode(200)
  async consent(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(ConsentRequestSchema)) _body: ConsentRequest,
  ): Promise<ProfileResponse> {
    const u = await this.prisma.user.update({
      where: { id: req.auth!.userId },
      data: { consentVersion: CONSENT_VERSION, consentGivenAt: new Date() },
    });
    return toProfile(u);
  }
}

function toProfile(u: {
  role: 'PARTICIPANT' | 'GRADER' | 'ADMIN';
  displayName: string | null;
  participantCode: string | null;
  consentVersion: string | null;
  consentGivenAt: Date | null;
}): ProfileResponse {
  return {
    role: u.role,
    displayName: u.role === 'PARTICIPANT' ? null : u.displayName,
    participantCode: u.participantCode ?? '',
    consentVersion: u.consentVersion,
    consentGivenAt: u.consentGivenAt?.toISOString() ?? null,
    // evaluators are research staff, not participants, so the student consent form isn't theirs
    consentRequired: u.role === 'PARTICIPANT' && !hasCurrentConsent(u),
  };
}
