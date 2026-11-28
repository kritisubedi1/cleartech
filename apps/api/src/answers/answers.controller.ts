import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AnswerReport, AnswerStatusResponse } from '@cleartech/shared';
import { mkdirSync } from 'node:fs';
import { extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { diskStorage } from 'multer';
import { ApiException } from '../common/api-exception.js';
import { env } from '../config/env.js';
import { AnswerRetryService, studentCanRetry } from '../pipeline/answer-retry.service.js';
import { PipelineService } from '../pipeline/pipeline.service.js';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js';
import { assertOwner } from '../common/ownership.js';
import {
  ALLOWED_AUDIO_TYPES,
  baseMimeType,
  checkAudioFile,
  MAX_AUDIO_BYTES,
  removeFile,
} from './audio-check.js';
import { DELIVERY_THRESHOLDS } from '../delivery/delivery-metrics.js';
import { ConsentGuard } from '../participants/consent.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockSession } from '../common/lock-session.js';
import { answerFailureMessage } from '../transcription/transcription-error.js';
import { usableRubricWhere } from '../questions/rubric-selection.js';

// shown to participants; the real error stays in the db/log
export const FAILED_ANSWER_MESSAGE = answerFailureMessage(null);

const storage = diskStorage({
  destination: (_req, _file, cb) => {
    mkdirSync(env().AUDIO_STORAGE_DIR, { recursive: true });
    cb(null, env().AUDIO_STORAGE_DIR);
  },
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname) || '.webm'}`),
});

@Controller()
@UseGuards(SessionGuard)
export class AnswersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pipeline: PipelineService,
    private readonly retries: AnswerRetryService,
  ) {}

  /** multipart/form-data with field "audio" (webm/ogg/wav/mp3/m4a, max 25 MB). */
  @Post('sessions/:sessionId/questions/:questionId/answers')
  @UseGuards(ConsentGuard)
  @UseInterceptors(
    FileInterceptor('audio', {
      storage,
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
  async upload(
    @Param('sessionId') sessionId: string,
    @Param('questionId') questionId: string,
    @Req() req: AuthedRequest,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<AnswerStatusResponse> {
    try {
      return await this.saveAnswer(sessionId, questionId, req.auth!.userId, file);
    } catch (e) {
      await removeFile(file?.path); // rejected, so don't keep the audio
      throw e;
    }
  }

  private async saveAnswer(
    sessionId: string,
    questionId: string,
    userId: string,
    file?: Express.Multer.File,
  ): Promise<AnswerStatusResponse> {
    if (!file)
      throw new ApiException(400, 'AUDIO_REQUIRED', 'Attach the recording in the "audio" field');
    await checkAudioFile(file.path, file.size);

    const answer = await this.prisma.$transaction(async (tx) => {
      await lockSession(tx, sessionId);
      const session = await tx.interviewSession.findUnique({ where: { id: sessionId } });
      if (!session) throw new ApiException(404, 'NOT_FOUND', 'Session not found');
      assertOwner(session.userId, userId);
      if (session.status !== 'IN_PROGRESS')
        throw new ApiException(409, 'SESSION_NOT_IN_PROGRESS', 'This session has already ended');

      const question = await tx.question.findUnique({ where: { id: questionId } });
      if (!question || !question.isActive || question.track !== session.track)
        throw new ApiException(404, 'NOT_FOUND', 'Question not found in this session');

      // one answer per question. only allow another try if the last one failed
      const earlier = await tx.answer.findMany({
        where: { sessionId, questionId },
        select: { status: true },
      });
      if (earlier.some((a) => a.status !== 'FAILED'))
        throw new ApiException(409, 'ALREADY_ANSWERED', 'You already answered this question.');

      // Pin the rubric version NOW so later rubric edits can never change this answer's grade.
      const rubric = await tx.rubric.findFirst({
        where: { questionId, ...usableRubricWhere() },
        orderBy: { version: 'desc' },
      });
      if (!rubric)
        throw new ApiException(409, 'NO_USABLE_RUBRIC', 'This question has no approved rubric yet');

      let created;
      try {
        created = await tx.answer.create({
          data: {
            sessionId,
            questionId,
            attempt: earlier.length + 1,
            rubricId: rubric.id,
            audioPath: file.filename,
            audioMimeType: baseMimeType(file.mimetype),
          },
        });
      } catch (e) {
        // two uploads at the same time (double click), the unique index only lets one in
        if ((e as { code?: string }).code === 'P2002')
          throw new ApiException(409, 'ALREADY_ANSWERED', 'You already answered this question.');
        throw e;
      }
      return created;
    });
    this.pipeline.run(answer.id);
    return { answerId: answer.id, status: answer.status, error: null, canRetry: false };
  }

  @Get('answers/:id/status')
  async status(@Param('id') id: string, @Req() req: AuthedRequest): Promise<AnswerStatusResponse> {
    const a = await this.prisma.answer.findUnique({
      where: { id },
      include: { session: { select: { userId: true } }, transcript: { select: { id: true } } },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    assertOwner(a.session.userId, req.auth!.userId);
    return {
      answerId: a.id,
      status: a.status,
      error: a.status === 'FAILED' ? answerFailureMessage(a.errorCode) : null,
      canRetry: studentCanRetry({ ...a, hasTranscript: a.transcript !== null }),
    };
  }

  /** CT-17: the student presses "Try again" after a temporary failure (timeout, service busy). */
  @Post('answers/:id/retry')
  @HttpCode(202)
  retry(@Param('id') id: string, @Req() req: AuthedRequest): Promise<AnswerStatusResponse> {
    return this.retries.retryForStudent(id, req.auth!.userId);
  }

  @Get('answers/:id/report')
  async report(@Param('id') id: string, @Req() req: AuthedRequest): Promise<AnswerReport> {
    const a = await this.prisma.answer.findUnique({
      where: { id },
      include: {
        session: { select: { userId: true } },
        question: true,
        transcript: true,
        rubric: true,
        contentGrade: { include: { scores: { include: { criterion: true } } } },
        deliveryMetrics: true,
      },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    assertOwner(a.session.userId, req.auth!.userId);
    if (a.status !== 'COMPLETE' || !a.contentGrade || !a.deliveryMetrics || !a.transcript)
      throw new ApiException(
        409,
        'REPORT_NOT_READY',
        `The report is not ready yet (status: ${a.status})`,
      );

    const { question: q, contentGrade: cg, deliveryMetrics: dm } = a;
    return {
      answerId: a.id,
      question: {
        id: q.id,
        slug: q.slug,
        track: q.track,
        title: q.title,
        prompt: q.prompt,
        difficulty: q.difficulty,
        timeLimitSec: q.timeLimitSec,
      },
      transcript: a.transcript.text,
      content: {
        score: cg.totalScore,
        maxScore: cg.maxScore,
        rubricVersion: a.rubric.version,
        referenceAnswer: a.rubric.referenceAnswer.trim(),
        criteria: cg.scores
          .sort((x, y) => x.criterion.sortOrder - y.criterion.sortOrder)
          .map((s) => ({
            key: s.criterion.key,
            description: s.criterion.description,
            pointsAwarded: s.pointsAwarded,
            pointsPossible: s.criterion.points,
            justification: s.justification,
            evidenceQuote: s.evidenceQuote,
            example: s.criterion.acceptablePhrasings[0] ?? null,
          })),
      },
      delivery: {
        wordsPerMinute: dm.wordsPerMinute,
        fillerCount: dm.fillerCount,
        fillerPerMinute: dm.fillerPerMinute,
        pauseCount: dm.pauseCount,
        longPauseCount: dm.longPauseCount,
        speakingTimeSec: Math.round(dm.speakingTimeMs / 100) / 10,
        observations: dm.observations,
        rulesVersion: dm.rulesVersion,
        typicalPace: { min: DELIVERY_THRESHOLDS.slowWpm, max: DELIVERY_THRESHOLDS.fastWpm },
      },
    };
  }
}
