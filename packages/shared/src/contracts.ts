import { z } from 'zod';
import { ANSWER_STATUSES, TRACKS } from './enums.js';

// ---------- Questions ----------
export const QuestionSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  track: z.enum(TRACKS),
  title: z.string(),
  prompt: z.string(),
  difficulty: z.number().int().min(1).max(3),
  timeLimitSec: z.number().int().positive(),
});
export type QuestionSummary = z.infer<typeof QuestionSummarySchema>;

// ---------- Sessions ----------
export const StartSessionRequestSchema = z.object({
  participantCode: z.string().min(3).max(32),
  track: z.enum(TRACKS),
});
export type StartSessionRequest = z.infer<typeof StartSessionRequestSchema>;

export const SessionResponseSchema = z.object({
  sessionId: z.string(),
  track: z.enum(TRACKS),
  questions: z.array(QuestionSummarySchema),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

// ---------- Answers ----------
export const AnswerStatusResponseSchema = z.object({
  answerId: z.string(),
  status: z.enum(ANSWER_STATUSES),
  error: z.string().nullable(),
});
export type AnswerStatusResponse = z.infer<typeof AnswerStatusResponseSchema>;

// ---------- Report: TWO independent sections, by design ----------
export const CriterionResultSchema = z.object({
  key: z.string(),
  description: z.string(),
  pointsAwarded: z.number(),
  pointsPossible: z.number(),
  justification: z.string(),
  evidenceQuote: z.string().nullable(),
});
export type CriterionResult = z.infer<typeof CriterionResultSchema>;

export const ContentReportSchema = z.object({
  score: z.number(),
  maxScore: z.number(),
  criteria: z.array(CriterionResultSchema),
  rubricVersion: z.number().int(),
});
export type ContentReport = z.infer<typeof ContentReportSchema>;

/** Delivery is reported as observations only. It has NO field that references the content score. */
export const DeliveryReportSchema = z.object({
  wordsPerMinute: z.number(),
  fillerCount: z.number().int(),
  fillerPerMinute: z.number(),
  pauseCount: z.number().int(),
  longPauseCount: z.number().int(),
  speakingTimeSec: z.number(),
  observations: z.array(z.string()),
  rulesVersion: z.string(),
});
export type DeliveryReport = z.infer<typeof DeliveryReportSchema>;

export const AnswerReportSchema = z.object({
  answerId: z.string(),
  question: QuestionSummarySchema,
  transcript: z.string(),
  content: ContentReportSchema,
  delivery: DeliveryReportSchema,
});
export type AnswerReport = z.infer<typeof AnswerReportSchema>;

// ---------- Human grading (blinded) ----------
export const HumanGradeRequestSchema = z.object({
  graderId: z.string(),
  notes: z.string().max(2000).optional(),
  scores: z
    .array(
      z.object({
        criterionKey: z.string(),
        pointsAwarded: z.number().min(0),
        comment: z.string().max(1000).optional(),
      }),
    )
    .min(1),
});
export type HumanGradeRequest = z.infer<typeof HumanGradeRequestSchema>;

export const TermAuditRequestSchema = z.object({
  missedTerms: z.array(z.string()),
  notes: z.string().max(2000).optional(),
  auditedById: z.string().optional(),
});
export type TermAuditRequest = z.infer<typeof TermAuditRequestSchema>;
