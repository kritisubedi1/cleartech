import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  HumanGradeRequestSchema,
  TermAuditRequestSchema,
  type GraderAnswer,
  type GraderQueueResponse,
  type HumanGradeRequest,
  type HumanGradeResponse,
  type TermAuditRequest,
  type TermAuditResponse,
} from '@cleartech/shared';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { GraderGuard } from './grader.guard.js';
import { HumanGradingService } from './human-grading.service.js';

/** Evaluator screen (CT-19). Logged in with MUN email + code, and the account must be a GRADER. */
@Controller('grader')
@UseGuards(SessionGuard, GraderGuard)
export class GraderController {
  constructor(private readonly grading: HumanGradingService) {}

  @Get('queue')
  queue(@Req() req: AuthedRequest): Promise<GraderQueueResponse> {
    return this.grading.queue(req.auth!.userId);
  }

  @Get('answers/:id')
  answer(@Req() req: AuthedRequest, @Param('id') id: string): Promise<GraderAnswer> {
    return this.grading.answer(req.auth!.userId, id);
  }

  @Post('answers/:id/grade')
  grade(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(HumanGradeRequestSchema)) body: HumanGradeRequest,
  ): Promise<HumanGradeResponse> {
    return this.grading.grade(req.auth!.userId, id, body);
  }

  @Post('answers/:id/term-audit')
  termAudit(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(TermAuditRequestSchema)) body: TermAuditRequest,
  ): Promise<TermAuditResponse> {
    return this.grading.termAudit(req.auth!.userId, id, body);
  }
}
