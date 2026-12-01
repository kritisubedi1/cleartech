import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Logger,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  cleanResumeText,
  ResumeQuestionsRequestSchema,
  RESUME_MAX_FOLLOW_UPS,
  ResumeFeedbackRequestSchema,
  ResumeReplyRequestSchema,
  type ResumeFeedbackRequest,
  type ResumeFeedbackResponse,
  type ResumeQuestionsRequest,
  type ResumeQuestionsResponse,
  type ResumeReplyResponse,
} from '@cleartech/shared';
import {
  ALLOWED_AUDIO_TYPES,
  baseMimeType,
  checkAudioFile,
  MAX_AUDIO_BYTES,
  removeFile,
} from '../answers/audio-check.js';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js';
import { ApiException } from '../common/api-exception.js';
import { RateLimiter } from '../common/rate-limiter.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { env } from '../config/env.js';
import { ConsentGuard } from '../participants/consent.guard.js';
import {
  TRANSCRIPTION_PROVIDER,
  type TranscriptionProvider,
} from '../transcription/transcription.types.js';
import { FOLLOW_UP_COACH, type FollowUpCoach } from './follow-up.types.js';
import { groundedQuestions } from './resume-check.js';
import { replyDelivery, summarizeDelivery } from './resume-delivery.js';
import { InterviewCallEnabledGuard, NO_REPLY, replyStorage } from './interview-call.controller.js';

const HOUR = 60 * 60 * 1000;

/**
 * Resume interview. Practice only: the resume and replies are used for one request
 * and never saved. Don't log them either.
 */
@Controller('interview-call/resume')
@UseGuards(InterviewCallEnabledGuard, SessionGuard, ConsentGuard)
export class ResumeController {
  private readonly logger = new Logger(ResumeController.name);
  private readonly askLimiter = new RateLimiter(10, HOUR);
  private readonly replyLimiter = new RateLimiter(60, HOUR);
  private readonly feedbackLimiter = new RateLimiter(10, HOUR);

  constructor(
    @Inject(FOLLOW_UP_COACH) private readonly coach: FollowUpCoach,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly transcriber: TranscriptionProvider,
  ) {}

  /** Opening questions. Made-up ones are dropped, and we ask again if too few are left. */
  @Post('questions')
  @HttpCode(200)
  async questions(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(ResumeQuestionsRequestSchema)) body: ResumeQuestionsRequest,
  ): Promise<ResumeQuestionsResponse> {
    this.checkLimit(this.askLimiter, req.auth!.userId);
    // clean again in case the browser didn't
    const resume = cleanResumeText(body.resumeText);
    let best: string[] = [];
    try {
      for (let attempt = 0; attempt < 2 && best.length < 2; attempt++) {
        const asked = await this.coach.askAboutResume({
          style: body.style,
          track: body.track,
          resume,
        });
        const kept = groundedQuestions(asked, resume);
        if (kept.length > best.length) best = kept;
      }
    } catch (e) {
      this.logger.warn(`Resume questions failed: ${(e as Error).message}`);
    }
    if (!best.length)
      throw new ApiException(
        503,
        'INTERNAL_ERROR',
        "The interviewer couldn't read the resume right now.",
      );
    return { questions: best };
  }

  /** A spoken reply: transcribe it, react, maybe ask a follow-up, then delete the audio. */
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
    @Req() req: AuthedRequest,
    // checked here (not with a pipe) so the audio still gets deleted if a field is wrong
    @Body() raw: unknown,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ResumeReplyResponse> {
    let jobId: string | null = null;
    try {
      if (!file)
        throw new ApiException(400, 'AUDIO_REQUIRED', 'Attach the recording in the "audio" field');
      const body = new ZodValidationPipe(ResumeReplyRequestSchema).transform(raw);
      this.checkLimit(this.replyLimiter, req.auth!.userId);
      await checkAudioFile(file.path, file.size);

      const heard = await this.transcriber.transcribe({ filePath: file.path, keyTerms: [] });
      jobId = heard.providerJobId;
      const transcript = heard.text.trim();
      const delivery = replyDelivery(heard.words, transcript);
      if (!transcript) return { transcript: '', reaction: NO_REPLY, followUp: null, delivery };

      const canFollowUp = body.canFollowUp && body.turns.length < RESUME_MAX_FOLLOW_UPS;
      const { reaction, followUp } = await this.coach.converse({
        style: body.style,
        resume: cleanResumeText(body.resumeText),
        turns: [...body.turns, { question: body.question, reply: transcript }],
        canFollowUp,
      });
      return { transcript, reaction, followUp: canFollowUp ? followUp : null, delivery };
    } catch (e) {
      if (e instanceof ApiException) throw e;
      this.logger.warn(`Resume reply failed: ${(e as Error).message}`);
      throw new ApiException(503, 'INTERNAL_ERROR', "The interviewer couldn't hear that reply.");
    } finally {
      await removeFile(file?.path);
      if (jobId && env().DELETE_PROVIDER_TRANSCRIPTS)
        await this.transcriber.deleteJob?.(jobId).catch(() => undefined);
    }
  }

  /** Feedback at the end. Not a score. If Claude is busy, we still send the delivery part. */
  @Post('feedback')
  @HttpCode(200)
  async feedback(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(ResumeFeedbackRequestSchema)) body: ResumeFeedbackRequest,
  ): Promise<ResumeFeedbackResponse> {
    this.checkLimit(this.feedbackLimiter, req.auth!.userId);
    const delivery = summarizeDelivery(
      body.items.flatMap((i) => i.turns.flatMap((t) => (t.delivery ? [t.delivery] : []))),
    );
    const answered = body.items.some((i) => i.turns.some((t) => t.reply.trim()));
    if (!answered) return { delivery, items: null, overall: null };
    try {
      const written = await this.coach.resumeFeedback({
        style: body.style,
        resume: cleanResumeText(body.resumeText),
        items: body.items.map((i) => ({
          turns: i.turns.map((t) => ({ question: t.question, reply: t.reply })),
        })),
      });
      return {
        delivery,
        items: written.items.map((w, n) => ({ question: body.items[n].turns[0].question, ...w })),
        overall: written.overall,
      };
    } catch (e) {
      this.logger.warn(`Resume feedback failed: ${(e as Error).message}`);
      return { delivery, items: null, overall: null };
    }
  }

  private checkLimit(limiter: RateLimiter, userId: string) {
    if (!limiter.allow(userId))
      throw new ApiException(429, 'RATE_LIMITED', 'Too many resume questions. Try again later.');
  }
}
