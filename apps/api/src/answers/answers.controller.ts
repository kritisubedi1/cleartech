import {
  Controller,
  Get,
  Param,
  Post,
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
import { PipelineService } from '../pipeline/pipeline.service.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ConsentGuard } from '../participants/consent.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { usableRubricWhere } from '../questions/rubric-selection.js';

// shown to participants; the real error stays in the db/log
export const FAILED_ANSWER_MESSAGE =
  'We could not process this recording. Please record your answer again.';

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
  ) {}

  /** multipart/form-data with field "audio" (webm/ogg/wav/mp3/m4a, max 25 MB). */
  @Post('sessions/:sessionId/questions/:questionId/answers')
  @UseGuards(ConsentGuard)
  @UseInterceptors(
    FileInterceptor('audio', {
      storage,
      limits: { fileSize: 25 * 1024 * 1024 },
      fileFilter: (_req, file, cb) =>
        file.mimetype.startsWith('audio/') || file.mimetype === 'video/webm'
          ? cb(null, true)
          : cb(
              new ApiException(
                415,
                'UNSUPPORTED_AUDIO_TYPE',
                `Unsupported file type: ${file.mimetype}`,
              ),
              false,
            ),
    }),
  )
  async upload(
    @Param('sessionId') sessionId: string,
    @Param('questionId') questionId: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<AnswerStatusResponse> {
    if (!file)
      throw new ApiException(400, 'AUDIO_REQUIRED', 'Attach the recording in the "audio" field');
    const session = await this.prisma.interviewSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new ApiException(404, 'NOT_FOUND', 'Session not found');
    if (session.status !== 'IN_PROGRESS')
      throw new ApiException(409, 'SESSION_NOT_IN_PROGRESS', 'This session has already ended');

    // Pin the rubric version NOW so later rubric edits can never change this answer's grade.
    const rubric = await this.prisma.rubric.findFirst({
      where: { questionId, ...usableRubricWhere() },
      orderBy: { version: 'desc' },
    });
    if (!rubric)
      throw new ApiException(409, 'NO_USABLE_RUBRIC', 'This question has no approved rubric yet');

    const answer = await this.prisma.answer.create({
      data: {
        sessionId,
        questionId,
        rubricId: rubric.id,
        audioPath: file.filename,
        audioMimeType: file.mimetype,
      },
    });
    this.pipeline.run(answer.id);
    return { answerId: answer.id, status: answer.status, error: null };
  }

  @Get('answers/:id/status')
  async status(@Param('id') id: string): Promise<AnswerStatusResponse> {
    const a = await this.prisma.answer.findUnique({ where: { id } });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
    return {
      answerId: a.id,
      status: a.status,
      error: a.status === 'FAILED' ? FAILED_ANSWER_MESSAGE : null,
    };
  }

  @Get('answers/:id/report')
  async report(@Param('id') id: string): Promise<AnswerReport> {
    const a = await this.prisma.answer.findUnique({
      where: { id },
      include: {
        question: true,
        transcript: true,
        rubric: true,
        contentGrade: { include: { scores: { include: { criterion: true } } } },
        deliveryMetrics: true,
      },
    });
    if (!a) throw new ApiException(404, 'NOT_FOUND', 'Answer not found');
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
        criteria: cg.scores
          .sort((x, y) => x.criterion.sortOrder - y.criterion.sortOrder)
          .map((s) => ({
            key: s.criterion.key,
            description: s.criterion.description,
            pointsAwarded: s.pointsAwarded,
            pointsPossible: s.criterion.points,
            justification: s.justification,
            evidenceQuote: s.evidenceQuote,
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
      },
    };
  }
}
