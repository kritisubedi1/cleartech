import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/admin.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toCsv } from './export-csv.js';
import { answerRows, criterionScoreRows, deliveryRows } from './research-export.js';

/**
 * Researcher exports. All require `Authorization: Bearer <ADMIN_TOKEN>`.
 * Grading itself happens on the evaluator screen (grader.controller.ts), where each
 * evaluator logs in as themselves.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Long-format export for analysis/agreement.py:
   * one row per (answer, criterion, rater) where rater is "ai" or grader_1, grader_2, ...
   */
  @Get('export/criterion-scores.csv')
  @Header('Content-Type', 'text/csv')
  async exportScores() {
    return toCsv(await criterionScoreRows(this.prisma));
  }

  /** One row per answer with AI and human totals, delivery metrics and the term check. */
  @Get('export/answers.csv')
  @Header('Content-Type', 'text/csv')
  async exportAnswers() {
    return toCsv(await answerRows(this.prisma));
  }

  @Get('export/delivery.csv')
  @Header('Content-Type', 'text/csv')
  async exportDelivery() {
    return toCsv(await deliveryRows(this.prisma));
  }
}
