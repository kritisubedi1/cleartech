import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Injectable,
  Logger,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  type CanActivate,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  FollowUpReplyRequestSchema,
  FollowUpRequestSchema,
  type FollowUpQuestionResponse,
  type FollowUpRequest,
  type FollowUpReplyResponse,
} from '@cleartech/shared';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { extname, join } from 'node:path';
import { diskStorage } from 'multer';
import {
  ALLOWED_AUDIO_TYPES,
  baseMimeType,
  checkAudioFile,
  MAX_AUDIO_BYTES,
  removeFile,
} from '../answers/audio-check.js';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js';
import { ApiException } from '../common/api-exception.js';
import { assertOwner } from '../common/ownership.js';
import { RateLimiter } from '../common/rate-limiter.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { env } from '../config/env.js';
import { ConsentGuard } from '../participants/consent.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { transcriptionKeyTerms } from '../transcription/spoken-terms.js';
import {
  TRANSCRIPTION_PROVIDER,
  type TranscriptionProvider,
} from '../transcription/transcription.types.js';
import { FOLLOW_UP_COACH, type FollowUpCoach } from './follow-up.types.js';

/** The whole feature is hidden unless INTERVIEW_CALL is on. Runs before the upload is saved. */
@Injectable()
export class InterviewCallEnabledGuard implements CanActivate {
  canActivate(): boolean {
    if (!env().INTERVIEW_CALL) throw new ApiException(404, 'NOT_FOUND', 'Not found');
    return true;
  }
}

// follow-up replies get their own folder and are deleted as soon as they're transcribed
export const replyStorage = diskStorage({
  destination: (_req, _file, cb) => {
    const dir = join(env().AUDIO_STORAGE_DIR, 'follow-ups');
    mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname) || '.webm'}`),
});

const HOUR = 60 * 60 * 1000;
export const NO_REPLY = "I couldn't hear an answer there, but that's okay. Let's keep going.";

@Controller('answers/:id/follow-up')
@UseGuards(InterviewCallEnabledGuard, SessionGuard, ConsentGuard)
export class InterviewCallController {
  private readonly logger = new Logger(InterviewCallController.name);
  // each call costs a little, so stop one student from running up a bill
  private readonly limiter = new RateLimiter(60, HOUR);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(FOLLOW_UP_COACH) private readonly coach: FollowUpCoach,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly transcriber: TranscriptionProvider,
  ) {}

  /** One follow-up question about a graded answer. */
  @Post()
  @HttpCode(200)
  async ask(
    @Param('id') id: string,
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(FollowUpRequestSchema)) body: FollowUpRequest,
  ): Promise<FollowUpQuestionResponse> {
    const a = await this.gradedAnswer(id, req.auth!.userId);
    this.checkLimit(req.auth!.userId);
    const missedPoints = (a.contentGrade?.scores ?? [])
      .filter((s) => s.pointsAwarded < s.criterion.points)
      .sort((x, y) => x.criterion.sortOrder - y.criterion.sortOrder)
      .map((s) => s.criterion.description);
    try {
      const question = await this.coach.ask({
        style: body.style,
        questionPrompt: a.question.prompt,
        transcript: a.transcript!.text,
        missedPoints,
      });
      return { question };
    } catch (e) {
      this.logger.warn(`Follow-up question failed: ${(e as Error).message}`);
      throw new ApiException(
        503,
        'INTERNAL_ERROR',
        "The interviewer couldn't think of a follow-up.",
      );
    }
  }

  /** The spoken reply to a follow-up. Transcribed, reacted to, then thrown away. */
  @Post('reply')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: replyStorage,
      limits: { fileSize: MAX_AUDIO_BYTES, files: 1 },
      fileFilter: (_req, file, cb) =>
        ALLOWED_AUDIO_TYPES.has(baseMimeType(file.mimetype))
          ? cb(null, true)
          : cb(
              new ApiException(415, 'UNSUPPORTED_AUDIO_TYPE', 'Please upload an audio recording.'),
              false,
            ),
    }),
  )
  async reply(
    @Param('id') id: string,
    @Req() req: AuthedRequest,
    // checked inside, so the uploaded audio is still deleted when the fields are wrong
    @Body() raw: unknown,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<FollowUpReplyResponse> {
    let jobId: string | null = null;
    try {
      if (!file)
        throw new ApiException(400, 'AUDIO_REQUIRED', 'Attach the recording in the "audio" field');
      const body = new ZodValidationPipe(FollowUpReplyRequestSchema).transform(raw);
      const a = await this.gradedAnswer(id, req.auth!.userId);
      this.checkLimit(req.auth!.userId);
      await checkAudioFile(file.path, file.size);

      const heard = await this.transcriber.transcribe({
        filePath: file.path,
        keyTerms: transcriptionKeyTerms(a.question.keyTerms),
      });
      jobId = heard.providerJobId;
      const transcript = heard.text.trim();
      if (!transcript) return { transcript: '', reaction: NO_REPLY };

      const reaction = await this.coach.react({
        style: body.style,
        questionPrompt: a.question.prompt,
        followUp: body.followUp,
        reply: transcript,
      });
      return { transcript, reaction };
    } catch (e) {
      if (e instanceof ApiException) throw e;
      this.logger.warn(`Follow-up reply failed: ${(e as Error).message}`);
      throw new ApiException(503, 'INTERNAL_ERROR', "The interviewer couldn't hear that reply.");
    } finally {
      // nothing from the follow-up is kept: not the audio here, not the copy at the provider
      await removeFile(file?.path);
      if (jobId && env().DELETE_PROVIDER_TRANSCRIPTS)
        await this.transcriber.deleteJob?.(jobId).catch(() => undefined);
    }
  }

  private async gradedAnswer(id: string, userId: string) {
    const a = await this.prisma.answer.findUnique({
      where: { id },
      include: {
        session: { select: { userId: true } },
        question: true,
        transcript: true,
        contentGrade: { include: { scores: { include: { criterion: true } } } },
      },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    assertOwner(a.session.userId, userId);
    if (a.status !== 'COMPLETE' || !a.transcript || !a.contentGrade)
      throw new ApiException(409, 'REPORT_NOT_READY', 'This answer is not finished yet.');
    return a;
  }

  private checkLimit(userId: string) {
    if (!this.limiter.allow(userId))
      throw new ApiException(429, 'RATE_LIMITED', 'Too many follow-ups. Try again later.');
  }
}
