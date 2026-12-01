import { z } from 'zod';
import { ANSWER_STATUSES, TRACKS } from './enums.js';
import { RESUME_MAX_CHARS, RESUME_MAX_FOLLOW_UPS, RESUME_QUESTION_COUNT } from './resume.js';

// ---------- Health ----------
export const HealthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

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

// GET /questions
export const QuestionListQuerySchema = z.object({
  track: z.enum(TRACKS).optional(),
});
export type QuestionListQuery = z.infer<typeof QuestionListQuerySchema>;

// ---------- Sessions ----------
// participant comes from the login now, not the request
export const StartSessionRequestSchema = z.object({
  track: z.enum(TRACKS),
});
export type StartSessionRequest = z.infer<typeof StartSessionRequestSchema>;

export const SessionResponseSchema = z.object({
  sessionId: z.string(),
  track: z.enum(TRACKS),
  questions: z.array(QuestionSummarySchema),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

export const SESSION_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'ABANDONED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

// GET /sessions/:id
export const SessionDetailResponseSchema = z.object({
  sessionId: z.string(),
  track: z.enum(TRACKS),
  status: z.enum(SESSION_STATUSES),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
  answers: z.array(
    z.object({
      answerId: z.string(),
      questionId: z.string(),
      status: z.enum(ANSWER_STATUSES),
      createdAt: z.string(),
    }),
  ),
});
export type SessionDetailResponse = z.infer<typeof SessionDetailResponseSchema>;

// POST /sessions/:id/complete
export const CompleteSessionResponseSchema = z.object({
  sessionId: z.string(),
  status: z.enum(SESSION_STATUSES),
  completedAt: z.string().nullable(),
});
export type CompleteSessionResponse = z.infer<typeof CompleteSessionResponseSchema>;

// ---------- Answers ----------
export const AnswerStatusResponseSchema = z.object({
  answerId: z.string(),
  status: z.enum(ANSWER_STATUSES),
  // only set when FAILED: our own wording, safe to show the student
  error: z.string().nullable(),
  // true when the student can safely press "Try again" (temporary failure, material still saved)
  canRetry: z.boolean(),
});
export type AnswerStatusResponse = z.infer<typeof AnswerStatusResponseSchema>;

// GET /admin/answers/:id/status (requires admin bearer token)
export const AdminAnswerStatusResponseSchema = AnswerStatusResponseSchema.extend({
  errorCode: z.string().nullable(),
  providerJobId: z.string().nullable(),
  model: z.string().nullable(),
  audioExpiresAt: z.string().nullable(),
});
export type AdminAnswerStatusResponse = z.infer<typeof AdminAnswerStatusResponseSchema>;

// ---------- Report: TWO independent sections, by design ----------
export const CriterionResultSchema = z.object({
  key: z.string(),
  description: z.string(),
  pointsAwarded: z.number(),
  pointsPossible: z.number(),
  justification: z.string(),
  evidenceQuote: z.string().nullable(),
  /** one way to say this point, from the rubric, so a student can see how to earn it */
  example: z.string().nullable(),
});
export type CriterionResult = z.infer<typeof CriterionResultSchema>;

export const ContentReportSchema = z.object({
  score: z.number(),
  maxScore: z.number(),
  criteria: z.array(CriterionResultSchema),
  rubricVersion: z.number().int(),
  /** the rubric's model answer, shown after the student has answered */
  referenceAnswer: z.string(),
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
  /** the pace range the delivery rules call typical, so the report can draw it */
  typicalPace: z.object({ min: z.number(), max: z.number() }),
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

// ---------- Human grading (blinded, CT-19) ----------
// Evaluators log in with their MUN email like students do. Their account has the GRADER role,
// and the grader id always comes from the login session, never from the request body.
// Nothing in this section ever carries the AI score or another evaluator's score.

// GET /grader/queue
export const GraderQueueItemSchema = z.object({
  answerId: z.string(),
  participantCode: z.string(),
  questionTitle: z.string(),
  track: z.enum(TRACKS),
  submittedAt: z.string(),
});
export type GraderQueueItem = z.infer<typeof GraderQueueItemSchema>;

export const GraderQueueResponseSchema = z.object({
  graded: z.number().int(),
  remaining: z.number().int(),
  items: z.array(GraderQueueItemSchema),
});
export type GraderQueueResponse = z.infer<typeof GraderQueueResponseSchema>;

// GET /grader/answers/:id
export const GraderAnswerSchema = z.object({
  answerId: z.string(),
  participantCode: z.string(),
  question: z.object({
    title: z.string(),
    prompt: z.string(),
    track: z.enum(TRACKS),
    keyTerms: z.array(z.string()),
  }),
  transcript: z.string(),
  rubric: z.object({
    version: z.number().int(),
    maxScore: z.number(),
    referenceAnswer: z.string(),
    criteria: z.array(
      z.object({
        key: z.string(),
        description: z.string(),
        points: z.number(),
        acceptablePhrasings: z.array(z.string()),
        commonMisconceptions: z.array(z.string()),
      }),
    ),
  }),
  // The transcription check is about the transcript, not the score, so it is shared
  termAudit: z
    .object({ missedTerms: z.array(z.string()), notes: z.string().nullable() })
    .nullable(),
});
export type GraderAnswer = z.infer<typeof GraderAnswerSchema>;

// POST /grader/answers/:id/grade
export const HumanGradeRequestSchema = z.object({
  notes: z.string().trim().max(2000).optional(),
  scores: z
    .array(
      z.object({
        criterionKey: z.string(),
        pointsAwarded: z.number().min(0).multipleOf(0.5),
        comment: z.string().trim().max(1000).optional(),
      }),
    )
    .min(1),
});
export type HumanGradeRequest = z.infer<typeof HumanGradeRequestSchema>;

export const HumanGradeResponseSchema = z.object({ id: z.string(), totalScore: z.number() });
export type HumanGradeResponse = z.infer<typeof HumanGradeResponseSchema>;

// POST /grader/answers/:id/term-audit
export const TermAuditRequestSchema = z.object({
  missedTerms: z.array(z.string().trim().min(1).max(100)).max(50),
  notes: z.string().trim().max(2000).optional(),
});
export type TermAuditRequest = z.infer<typeof TermAuditRequestSchema>;

export const TermAuditResponseSchema = z.object({
  answerId: z.string(),
  expectedTerms: z.array(z.string()),
  missedTerms: z.array(z.string()),
  notes: z.string().nullable(),
});
export type TermAuditResponse = z.infer<typeof TermAuditResponseSchema>;

// GET /results/summary (ADMIN only). Only answers marked by at least two human graders are shown,
// so nobody can see an AI score for an answer that still needs blind grading.
export const ResultsPointSchema = z.object({
  answerId: z.string(),
  participantCode: z.string(),
  track: z.enum(TRACKS),
  questionSlug: z.string(),
  maxScore: z.number(),
  aiTotal: z.number(),
  humanTotals: z.array(z.number()),
  aiPct: z.number(),
  humanPct: z.number(),
});
export type ResultsPoint = z.infer<typeof ResultsPointSchema>;

export const ResultsSummarySchema = z.object({
  counts: z.object({
    completeAnswers: z.number().int(),
    aiGraded: z.number().int(),
    oneHumanGrade: z.number().int(),
    fullyGraded: z.number().int(),
  }),
  /** mean of |AI % - human average %| over fully graded answers, null if none */
  meanAbsDiffPct: z.number().nullable(),
  /** mean of (AI % - human average %): above 0 means the AI gave more marks */
  meanBiasPct: z.number().nullable(),
  /** share of criteria where the AI gave exactly the same points as a grader (0 to 1) */
  aiHumanExact: z.number().nullable(),
  /** share of criteria where the two graders gave exactly the same points (0 to 1) */
  humanHumanExact: z.number().nullable(),
  byTrack: z.array(
    z.object({ track: z.enum(TRACKS), n: z.number().int(), meanAbsDiffPct: z.number().nullable() }),
  ),
  points: z.array(ResultsPointSchema),
});
export type ResultsSummary = z.infer<typeof ResultsSummarySchema>;

// ---------- Admin console (ADMIN only) ----------
// Participants appear by code only. Grader rows carry counts, never the marks they gave.

// GET /console/overview
export const ConsoleOverviewSchema = z.object({
  participants: z.object({
    total: z.number().int(),
    consented: z.number().int(),
    activeLast7Days: z.number().int(),
  }),
  rounds: z.object({
    total: z.number().int(),
    completed: z.number().int(),
    inProgress: z.number().int(),
    abandoned: z.number().int(),
  }),
  answers: z.object({
    total: z.number().int(),
    byStatus: z.record(z.enum(ANSWER_STATUSES), z.number().int()),
  }),
  grading: z.object({
    completeAnswers: z.number().int(),
    noGrades: z.number().int(),
    oneGrade: z.number().int(),
    twoGrades: z.number().int(),
    graders: z.array(
      z.object({
        name: z.string(),
        role: z.enum(['GRADER', 'ADMIN']),
        graded: z.number().int(),
        remaining: z.number().int(),
        lastGradedAt: z.string().nullable(),
      }),
    ),
  }),
  questions: z.object({ active: z.number().int(), total: z.number().int() }),
  /** answers per day for the last 14 days, oldest first */
  activity: z.array(z.object({ day: z.string(), answers: z.number().int() })),
  failed: z.array(
    z.object({
      answerId: z.string(),
      participantCode: z.string(),
      questionTitle: z.string(),
      errorCode: z.string().nullable(),
      attempt: z.number().int(),
      updatedAt: z.string(),
    }),
  ),
  recent: z.array(
    z.object({
      answerId: z.string(),
      participantCode: z.string(),
      questionTitle: z.string(),
      track: z.enum(TRACKS),
      status: z.enum(ANSWER_STATUSES),
      createdAt: z.string(),
    }),
  ),
});
export type ConsoleOverview = z.infer<typeof ConsoleOverviewSchema>;

// GET /console/participants
export const ConsoleParticipantSchema = z.object({
  participantCode: z.string(),
  consentVersion: z.string().nullable(),
  consentGivenAt: z.string().nullable(),
  joinedAt: z.string(),
  lastActiveAt: z.string().nullable(),
  rounds: z.number().int(),
  completedRounds: z.number().int(),
  answers: z.number().int(),
  failedAnswers: z.number().int(),
  tracks: z.array(z.enum(TRACKS)),
});
export type ConsoleParticipant = z.infer<typeof ConsoleParticipantSchema>;

// GET /console/questions
export const ConsoleQuestionSchema = z.object({
  slug: z.string(),
  title: z.string(),
  track: z.enum(TRACKS),
  difficulty: z.number().int(),
  timeLimitSec: z.number().int(),
  isActive: z.boolean(),
  rubricVersion: z.number().int().nullable(),
  rubricStatus: z.enum(['DRAFT', 'IN_REVIEW', 'LOCKED', 'RETIRED']).nullable(),
  maxScore: z.number().nullable(),
  criteria: z.number().int(),
  answers: z.number().int(),
});
export type ConsoleQuestion = z.infer<typeof ConsoleQuestionSchema>;

// ---- Interview call (practice only, off during the pilot) ----
// The follow-up questions and replies are never stored or graded.

// How the interviewer talks in the follow-ups. Only changes the wording, never a grade.
export const INTERVIEWER_STYLES = ['friendly', 'neutral', 'tough'] as const;
export const InterviewerStyleSchema = z.enum(INTERVIEWER_STYLES);
export type InterviewerStyle = z.infer<typeof InterviewerStyleSchema>;

// POST /answers/:id/follow-up  (JSON body, optional: { style })
// an empty body (or none at all) means the friendly style
export const FollowUpRequestSchema = z
  .object({ style: InterviewerStyleSchema.default('friendly') })
  .default({ style: 'friendly' });
export type FollowUpRequest = z.infer<typeof FollowUpRequestSchema>;

export const FollowUpQuestionResponseSchema = z.object({
  question: z.string().min(1),
});
export type FollowUpQuestionResponse = z.infer<typeof FollowUpQuestionResponseSchema>;

// POST /answers/:id/follow-up/reply (multipart: "audio", "followUp" (the question that was asked), "style")
export const FollowUpReplyRequestSchema = z.object({
  followUp: z.string().trim().min(1).max(400),
  style: InterviewerStyleSchema.default('friendly'),
});
export type FollowUpReplyRequest = z.infer<typeof FollowUpReplyRequestSchema>;

export const FollowUpReplyResponseSchema = z.object({
  transcript: z.string(),
  reaction: z.string().min(1),
});
export type FollowUpReplyResponse = z.infer<typeof FollowUpReplyResponseSchema>;

// POST /interview-call/resume/questions. Text is cleaned first and never saved.
export const ResumeQuestionsRequestSchema = z.object({
  resumeText: z.string().trim().min(80).max(RESUME_MAX_CHARS),
  /** left out for the resume interview */
  track: z.enum(TRACKS).optional(),
  style: InterviewerStyleSchema.default('friendly'),
});
export type ResumeQuestionsRequest = z.infer<typeof ResumeQuestionsRequestSchema>;

export const ResumeQuestionsResponseSchema = z.object({
  questions: z.array(z.string().min(1)).min(1).max(RESUME_QUESTION_COUNT),
});
export type ResumeQuestionsResponse = z.infer<typeof ResumeQuestionsResponseSchema>;

/** An earlier question and reply on the same resume item. */
export const ResumeTurnSchema = z.object({
  question: z.string().trim().min(1).max(400),
  reply: z.string().trim().max(4000),
});
export type ResumeTurn = z.infer<typeof ResumeTurnSchema>;

// multipart fields are text, so turns come as JSON
const jsonField = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => {
    if (typeof v !== 'string') return v;
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }, schema);
const boolField = z.preprocess(
  (v) => (v === 'true' ? true : v === 'false' ? false : v),
  z.boolean(),
);

// POST /interview-call/resume/reply (multipart). The audio is thrown away after. We send the
// resume and earlier turns again so the follow-up makes sense.
export const ResumeReplyRequestSchema = z.object({
  /** the question being answered */
  question: z.string().trim().min(1).max(400),
  resumeText: z.string().trim().min(80).max(RESUME_MAX_CHARS),
  turns: jsonField(z.array(ResumeTurnSchema).max(RESUME_MAX_FOLLOW_UPS)).default([]),
  /** false once the follow-ups are used up */
  canFollowUp: boolField.default(true),
  style: InterviewerStyleSchema.default('friendly'),
});
export type ResumeReplyRequest = z.infer<typeof ResumeReplyRequestSchema>;

/** How one reply was said. Plain counts from the word timings, the same rules as the report. */
export const ReplyDeliverySchema = z.object({
  wordCount: z.number().int().min(0),
  speakingTimeMs: z.number().int().min(0),
  wordsPerMinute: z.number().min(0),
  fillerCount: z.number().int().min(0),
  longPauseCount: z.number().int().min(0),
  /** phrases like "I think" or "maybe" */
  hedges: z.array(z.string().max(40)).max(50),
});
export type ReplyDelivery = z.infer<typeof ReplyDeliverySchema>;

export const ResumeReplyResponseSchema = z.object({
  transcript: z.string(),
  reaction: z.string(),
  /** next question, or null to move on */
  followUp: z.string().nullable(),
  delivery: ReplyDeliverySchema,
});
export type ResumeReplyResponse = z.infer<typeof ResumeReplyResponseSchema>;

// POST /interview-call/resume/feedback. Feedback at the end. Not a score, not saved.
export const ResumeFeedbackRequestSchema = z.object({
  resumeText: z.string().trim().min(80).max(RESUME_MAX_CHARS),
  style: InterviewerStyleSchema.default('friendly'),
  items: z
    .array(
      z.object({
        turns: z
          .array(ResumeTurnSchema.extend({ delivery: ReplyDeliverySchema.optional() }))
          .min(1)
          .max(RESUME_MAX_FOLLOW_UPS + 1),
      }),
    )
    .min(1)
    .max(RESUME_QUESTION_COUNT),
});
export type ResumeFeedbackRequest = z.infer<typeof ResumeFeedbackRequestSchema>;

export const ResumeFeedbackResponseSchema = z.object({
  /** delivery over all replies (plain rules, no AI) */
  delivery: z.object({
    wordsPerMinute: z.number().min(0),
    pace: z.enum(['slow', 'typical', 'fast', 'none']),
    slowWpm: z.number(),
    fastWpm: z.number(),
    fillerCount: z.number().int().min(0),
    longPauseCount: z.number().int().min(0),
    hedgeCount: z.number().int().min(0),
    /** most used unsure phrases */
    topHedges: z.array(z.string()),
    notes: z.array(z.string()),
  }),
  /** per question, or null if the AI was busy */
  items: z
    .array(z.object({ question: z.string(), strength: z.string(), improve: z.string() }))
    .nullable(),
  overall: z.string().nullable(),
});
export type ResumeFeedbackResponse = z.infer<typeof ResumeFeedbackResponseSchema>;

// ---- My progress (a student's own finished answers over time) ----
// GET /me/progress. Technical scores and pace are kept as separate fields, like in the report.
export const ProgressAnswerSchema = z.object({
  answerId: z.string(),
  questionTitle: z.string(),
  track: z.enum(TRACKS),
  answeredAt: z.string(),
  score: z.number(),
  maxScore: z.number(),
  /** score as a % of the question's maximum, so 4- and 10-point questions compare */
  percent: z.number(),
  wordsPerMinute: z.number().nullable(),
});
export type ProgressAnswer = z.infer<typeof ProgressAnswerSchema>;

export const ProgressResponseSchema = z.object({
  /** finished answers only, oldest first */
  answers: z.array(ProgressAnswerSchema),
  byTrack: z.array(
    z.object({
      track: z.enum(TRACKS),
      answers: z.number().int(),
      averagePercent: z.number(),
    }),
  ),
  averagePercent: z.number().nullable(),
  sessions: z.number().int(),
  /** the delivery rules' typical pace range, for the pace chart */
  typicalPace: z.object({ min: z.number(), max: z.number() }),
});
export type ProgressResponse = z.infer<typeof ProgressResponseSchema>;
