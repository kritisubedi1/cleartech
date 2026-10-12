import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  RequestCodeRequestSchema,
  VerifyCodeRequestSchema,
  type AuthSessionResponse,
  type RequestCodeRequest,
  type RequestCodeResponse,
  type VerifyCodeRequest,
} from '@cleartech/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuthService } from './auth.service.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './cookies.js';
import { SessionGuard, type AuthedRequest } from './session.guard.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('request-code')
  @HttpCode(200)
  async requestCode(
    @Body(new ZodValidationPipe(RequestCodeRequestSchema)) body: RequestCodeRequest,
    @Req() req: Request,
  ): Promise<RequestCodeResponse> {
    const { expiresInSec } = await this.auth.requestCode(body.email, req.ip ?? 'unknown');
    // same message whether or not this email has logged in before
    return { message: 'We sent a 6-digit code to your MUN email.', expiresInSec };
  }

  @Post('verify-code')
  @HttpCode(200)
  async verifyCode(
    @Body(new ZodValidationPipe(VerifyCodeRequestSchema)) body: VerifyCodeRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const { token, session } = await this.auth.verifyCode(
      body.email,
      body.code,
      req.ip ?? 'unknown',
    );
    setSessionCookie(res, token, session.expiresAt);
    return { accountId: session.accountId, expiresAt: session.expiresAt.toISOString() };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthedRequest): AuthSessionResponse {
    const s = req.auth!;
    return { accountId: s.accountId, expiresAt: s.expiresAt.toISOString() };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    await this.auth.logout(readSessionToken(req));
    clearSessionCookie(res);
    return { ok: true };
  }
}
