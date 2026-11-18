/**
 * Pipeline 1: is the answer technically correct?
 * This folder must never import from ../delivery (src/architecture.spec.ts checks it).
 * It reads the transcript text and the rubric pinned to the answer, and only writes content_grades.
 */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { stripFillers } from '../common/text/fillers.js';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CONTENT_GRADER, type ContentGrader } from './grading.types.js';
import { normalizeGrade } from './normalize-grade.js';

@Injectable()
export class ContentGradingService {
  private readonly logger = new Logger(ContentGradingService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CONTENT_GRADER) private readonly grader: ContentGrader,
  ) {}

  async gradeAnswer(answerId: string): Promise<void> {
    const answer = await this.prisma.answer.findUniqueOrThrow({
      where: { id: answerId },
      include: {
        transcript: true,
        question: true,
        rubric: { include: { criteria: { orderBy: { sortOrder: 'asc' } } } },
      },
    });
    if (!answer.transcript) throw new Error(`Answer ${answerId} has no transcript`);

    const rubric = {
      questionPrompt: answer.question.prompt,
      maxScore: answer.rubric.maxScore,
      criteria: answer.rubric.criteria.map((c) => ({
        key: c.key,
        description: c.description,
        points: c.points,
        acceptablePhrasings: c.acceptablePhrasings,
        commonMisconceptions: c.commonMisconceptions,
      })),
    };

    const started = Date.now();
    const { output, raw } = await this.grader.grade({
      rubric,
      transcript: stripFillers(answer.transcript.text),
    });
    const latencyMs = Date.now() - started;
    const graded = normalizeGrade(rubric, output);
    for (const c of graded.criteria.filter((c) => c.needsReview))
      this.logger.warn(`Answer ${answerId}: points for "${c.key}" may not match the justification, please check (#88)`);
    const criterionIdByKey = new Map(answer.rubric.criteria.map((c) => [c.key, c.id]));

    await this.prisma.$transaction(async (tx) => {
      await tx.contentGrade.deleteMany({ where: { answerId } }); // re-grade = replace
      await tx.contentGrade.create({
        data: {
          answerId,
          rubricId: answer.rubricId,
          model: this.grader.modelName,
          promptVersion: env().GRADER_PROMPT_VERSION,
          totalScore: graded.totalScore,
          maxScore: graded.maxScore,
          rawResponse: JSON.parse(JSON.stringify(raw)),
          latencyMs,
          scores: {
            create: graded.criteria.map((c) => ({
              criterionId: criterionIdByKey.get(c.key)!,
              pointsAwarded: c.pointsAwarded,
              justification: c.justification,
              evidenceQuote: c.evidenceQuote,
            })),
          },
        },
      });
    });
  }
}
