import type { Page, Route } from '@playwright/test';
import type { ZodType } from 'zod';
import {
  AnswerReportSchema,
  AnswerStatusResponseSchema,
  ApiErrorSchema,
  AuthSessionResponseSchema,
  CONSENT_VERSION,
  CompleteSessionResponseSchema,
  ConsoleOverviewSchema,
  ConsoleParticipantSchema,
  ConsoleQuestionSchema,
  FollowUpQuestionResponseSchema,
  FollowUpReplyResponseSchema,
  ResumeQuestionsResponseSchema,
  ResumeFeedbackResponseSchema,
  ResumeReplyResponseSchema,
  ProgressResponseSchema,
  GraderAnswerSchema,
  GraderQueueResponseSchema,
  HumanGradeRequestSchema,
  HumanGradeResponseSchema,
  ProfileResponseSchema,
  RequestCodeResponseSchema,
  ResultsSummarySchema,
  SessionDetailResponseSchema,
  SessionResponseSchema,
  TermAuditResponseSchema,
  type AnswerStatus,
  type ErrorCode,
  type QuestionSummary,
} from '@cleartech/shared';

/**
 * A small fake of the ClearTech API that runs inside the browser through page.route.
 * Every response is checked against the shared zod contracts before it is sent, so if the
 * API contract changes and the web app is not updated, these tests fail.
 */

export type Role = 'PARTICIPANT' | 'GRADER' | 'ADMIN';

/** The code the fake API accepts. Anything else is rejected like a wrong code. */
export const LOGIN_CODE = '123456';

export const QUESTIONS: QuestionSummary[] = [
  {
    id: 'q-bfs',
    slug: 'dsa-bfs-vs-dfs',
    track: 'DSA',
    title: 'BFS vs DFS',
    prompt: 'Explain the difference between breadth-first search and depth-first search.',
    difficulty: 2,
    timeLimitSec: 180,
  },
  {
    id: 'q-stack',
    slug: 'dsa-stack-vs-queue',
    track: 'DSA',
    title: 'Stacks and queues',
    prompt: 'Explain the difference between a stack and a queue.',
    difficulty: 1,
    timeLimitSec: 120,
  },
];

const PROGRESS = {
  answers: [
    {
      answerId: 'ans-1',
      questionTitle: 'BFS vs DFS',
      track: 'DSA' as const,
      answeredAt: '2026-11-20T15:00:00.000Z',
      score: 1.5,
      maxScore: 4,
      percent: 37.5,
      wordsPerMinute: 95,
    },
    {
      answerId: 'ans-1',
      questionTitle: 'Stacks and queues',
      track: 'DSA' as const,
      answeredAt: '2026-11-24T15:00:00.000Z',
      score: 3,
      maxScore: 4,
      percent: 75,
      wordsPerMinute: 132,
    },
  ],
  byTrack: [{ track: 'DSA' as const, answers: 2, averagePercent: 56.3 }],
  averagePercent: 56.3,
  sessions: 2,
  typicalPace: { min: 110, max: 170 },
};
const EMPTY_PROGRESS = { ...PROGRESS, answers: [], byTrack: [], averagePercent: null, sessions: 0 };

/** what the fake interviewer says in the interview call */
export const FOLLOW_UP = 'Why does breadth-first search need a queue?';
export const REACTION = 'Nice, the queue keeps the nodes in the order you found them.';
export const RESUME_QUESTIONS = [
  'Your chat app used Redis for presence. Why Redis and not the database?',
  'How did you test the Kafka services in your internship?',
];
export const RESUME_REACTION = 'Good, keeping presence in memory makes sense.';
export const RESUME_FOLLOW_UP = 'How did the app handle a user who lost their connection?';
export const RESUME_STRENGTH = 'You explained why Redis suited presence.';
export const RESUME_LAST_REACTION = 'Clear, retrying with a backoff is the right call.';

const now = () => new Date().toISOString();

function send<T>(route: Route, schema: ZodType<T>, body: T, status = 200) {
  // throws, and fails the test, if the fake answer doesn't match the real contract
  const checked = schema.parse(body);
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(checked) });
}

function fail(route: Route, status: number, code: ErrorCode, message: string) {
  const body = ApiErrorSchema.parse({ error: { code, message, requestId: 'test-request' } });
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

export interface MockOptions {
  /** true: a student who hasn't finished any answers yet */
  noProgress?: boolean;
  /** false: the API has the interview call switched off, so follow-ups answer 404 */
  followUps?: boolean;
  role?: Role;
  /** start already logged in (skips the login page) */
  loggedIn?: boolean;
  /** start with consent already given */
  consented?: boolean;
  /** answers waiting in the grader queue */
  queue?: number;
}

export class MockApi {
  role: Role;
  loggedIn: boolean;
  consented: boolean;
  /** requests the app made, for assertions like "never asked for the AI score" */
  readonly calls: string[] = [];
  readonly gradesSubmitted: unknown[] = [];
  private statusPolls = 0;
  private queue: { answerId: string; participantCode: string; questionTitle: string }[];
  private graded = 0;
  private followUps: boolean;
  private noProgress: boolean;
  /** the interviewer style sent with each follow-up request */
  followUpStyles: string[] = [];
  /** what the app sent for resume questions (the cleaned text), so tests can check it */
  readonly resumesSent: { resumeText: string; track?: string; style: string }[] = [];
  /** what the app sent for the end-of-interview feedback */
  readonly feedbackSent: { items: { turns: { question: string; reply: string }[] }[] }[] = [];
  /** raw multipart bodies of the resume replies */
  readonly resumeReplies: string[] = [];

  constructor(opts: MockOptions = {}) {
    this.role = opts.role ?? 'PARTICIPANT';
    this.followUps = opts.followUps ?? true;
    this.noProgress = opts.noProgress ?? false;
    this.loggedIn = opts.loggedIn ?? false;
    this.consented = opts.consented ?? this.role !== 'PARTICIPANT';
    this.queue = Array.from({ length: opts.queue ?? 2 }, (_, i) => ({
      answerId: `a-${i + 1}`,
      participantCode: `P0${i + 3}`,
      questionTitle: i % 2 ? 'Stacks and queues' : 'BFS vs DFS',
    }));
  }

  async install(page: Page) {
    await page.route('**/api/**', (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, '');
    const method = req.method();
    this.calls.push(`${method} ${path}`);

    // ---- login ----
    if (path === '/auth/request-code' && method === 'POST')
      return send(route, RequestCodeResponseSchema, {
        message: 'If this is a valid MUN email, a code is on its way.',
        expiresInSec: 600,
      });
    if (path === '/auth/verify-code' && method === 'POST') {
      const { code } = req.postDataJSON() as { code: string };
      if (code !== LOGIN_CODE)
        return fail(
          route,
          400,
          'INVALID_LOGIN_CODE',
          'That code is not right. Check it and try again.',
        );
      this.loggedIn = true;
      return send(route, AuthSessionResponseSchema, { accountId: 'acc-1', expiresAt: now() });
    }
    if (path === '/auth/logout' && method === 'POST') {
      this.loggedIn = false;
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    }
    if (!this.loggedIn) return fail(route, 401, 'UNAUTHORIZED', 'Please log in.');
    if (path === '/auth/me')
      return send(route, AuthSessionResponseSchema, { accountId: 'acc-1', expiresAt: now() });

    // ---- participant ----
    if (path === '/me' && method === 'GET')
      return send(route, ProfileResponseSchema, this.profile());
    if (path === '/me/consent' && method === 'POST') {
      this.consented = true;
      return send(route, ProfileResponseSchema, this.profile());
    }
    if (path === '/sessions' && method === 'POST')
      return send(route, SessionResponseSchema, {
        sessionId: 's-1',
        track: 'DSA',
        questions: QUESTIONS,
      });
    if (path === '/sessions/s-1' && method === 'GET')
      return send(route, SessionDetailResponseSchema, {
        sessionId: 's-1',
        track: 'DSA',
        status: 'IN_PROGRESS',
        startedAt: now(),
        completedAt: null,
        answers: [],
      });
    if (path === '/sessions/s-1/complete' && method === 'POST')
      return send(route, CompleteSessionResponseSchema, {
        sessionId: 's-1',
        status: 'COMPLETED',
        completedAt: now(),
      });
    if (/^\/sessions\/s-1\/questions\/[^/]+\/answers$/.test(path) && method === 'POST')
      return send(route, AnswerStatusResponseSchema, {
        answerId: 'ans-1',
        status: 'UPLOADED',
        error: null,
        canRetry: false,
      });
    if (path === '/answers/ans-1/status') {
      // one poll while it's being scored, then done
      const status: AnswerStatus = this.statusPolls++ < 1 ? 'SCORING' : 'COMPLETE';
      return send(route, AnswerStatusResponseSchema, {
        answerId: 'ans-1',
        status,
        error: null,
        canRetry: false,
      });
    }
    if (path === '/answers/ans-1/report') return send(route, AnswerReportSchema, REPORT);
    if (path === '/me/progress')
      return send(route, ProgressResponseSchema, this.noProgress ? EMPTY_PROGRESS : PROGRESS);
    // interview call (practice only)
    if (path.startsWith('/answers/ans-1/follow-up') && !this.followUps)
      return fail(route, 404, 'NOT_FOUND', 'Not found');
    if (path === '/answers/ans-1/follow-up' && method === 'POST') {
      this.followUpStyles.push((route.request().postDataJSON() as { style?: string })?.style ?? '');
      return send(route, FollowUpQuestionResponseSchema, { question: FOLLOW_UP });
    }
    if (path === '/answers/ans-1/follow-up/reply' && method === 'POST')
      return send(route, FollowUpReplyResponseSchema, {
        transcript: 'because it goes level by level',
        reaction: REACTION,
      });

    if (path === '/interview-call/resume/questions' && method === 'POST') {
      this.resumesSent.push(route.request().postDataJSON());
      return send(route, ResumeQuestionsResponseSchema, { questions: RESUME_QUESTIONS });
    }
    if (path === '/interview-call/resume/reply' && method === 'POST') {
      // the first reply on an item gets a follow-up, like a real interviewer digging in
      const body = route.request().postDataBuffer()?.toString('utf8') ?? '';
      this.resumeReplies.push(body);
      const first = /name="turns"\r\n\r\n\[\]/.test(body);
      return send(route, ResumeReplyResponseSchema, {
        transcript: 'we used Redis for presence',
        reaction: first ? RESUME_REACTION : RESUME_LAST_REACTION,
        followUp: first ? RESUME_FOLLOW_UP : null,
        delivery: {
          wordCount: 40,
          speakingTimeMs: 20_000,
          wordsPerMinute: 120,
          fillerCount: 1,
          longPauseCount: 0,
          hedges: ['i think'],
        },
      });
    }

    if (path === '/interview-call/resume/feedback' && method === 'POST') {
      const body = route.request().postDataJSON();
      this.feedbackSent.push(body);
      return send(route, ResumeFeedbackResponseSchema, {
        delivery: {
          wordsPerMinute: 120,
          pace: 'typical',
          slowWpm: 110,
          fastWpm: 170,
          fillerCount: 2,
          longPauseCount: 0,
          hedgeCount: 2,
          topHedges: ['I think'],
          notes: ['Your pace, about 120 words per minute, was in the usual range.'],
        },
        items: body.items.map((i: { turns: { question: string }[] }) => ({
          question: i.turns[0].question,
          strength: RESUME_STRENGTH,
          improve: 'Add how many users it had.',
        })),
        overall: 'End each answer with the result.',
      });
    }

    // ---- evaluator screen ----
    if (path.startsWith('/grader') && this.role === 'PARTICIPANT')
      return fail(route, 403, 'FORBIDDEN', 'Only evaluators can open this page.');
    if (path === '/grader/queue')
      return send(route, GraderQueueResponseSchema, {
        graded: this.graded,
        remaining: this.queue.length,
        items: this.queue.map((q) => ({ ...q, track: 'DSA' as const, submittedAt: now() })),
      });
    const graderAnswer = path.match(/^\/grader\/answers\/([^/]+)$/);
    if (graderAnswer) {
      const item = this.queue.find((q) => q.answerId === graderAnswer[1]);
      if (!item) return fail(route, 404, 'NOT_FOUND', 'Answer not found');
      return send(route, GraderAnswerSchema, {
        ...GRADER_ANSWER,
        answerId: item.answerId,
        participantCode: item.participantCode,
      });
    }
    const grade = path.match(/^\/grader\/answers\/([^/]+)\/grade$/);
    if (grade && method === 'POST') {
      const body = HumanGradeRequestSchema.parse(req.postDataJSON());
      this.gradesSubmitted.push(body);
      this.queue = this.queue.filter((q) => q.answerId !== grade[1]);
      this.graded++;
      const total = body.scores.reduce((s, x) => s + x.pointsAwarded, 0);
      return send(route, HumanGradeResponseSchema, { id: `g-${this.graded}`, totalScore: total });
    }
    const audit = path.match(/^\/grader\/answers\/([^/]+)\/term-audit$/);
    if (audit && method === 'POST') {
      const body = req.postDataJSON() as { missedTerms: string[]; notes?: string };
      return send(route, TermAuditResponseSchema, {
        answerId: audit[1],
        expectedTerms: GRADER_ANSWER.question.keyTerms,
        missedTerms: body.missedTerms,
        notes: body.notes ?? null,
      });
    }

    // ---- admin only ----
    if ((path.startsWith('/console') || path.startsWith('/results')) && this.role !== 'ADMIN')
      return fail(route, 403, 'FORBIDDEN', 'Only the research admin can open this page.');
    if (path === '/results/summary') return send(route, ResultsSummarySchema, RESULTS);
    if (path === '/console/overview') return send(route, ConsoleOverviewSchema, overview());
    if (path === '/console/participants')
      return send(route, ConsoleParticipantSchema.array(), PARTICIPANTS);
    if (path === '/console/questions')
      return send(route, ConsoleQuestionSchema.array(), CONSOLE_QUESTIONS);

    return fail(route, 404, 'NOT_FOUND', `The test API has no route for ${method} ${path}`);
  }

  private profile() {
    const student = this.role === 'PARTICIPANT';
    return {
      role: this.role,
      displayName: student ? null : this.role === 'ADMIN' ? 'Research lead' : 'Grader A',
      participantCode: student ? 'P03' : this.role === 'ADMIN' ? 'P01' : 'P02',
      consentVersion: this.consented ? CONSENT_VERSION : null,
      consentGivenAt: this.consented ? now() : null,
      consentRequired: student && !this.consented,
    };
  }
}

// ---------- fixtures ----------

const REPORT = {
  answerId: 'ans-1',
  question: QUESTIONS[0],
  transcript:
    'BFS goes level by level with a queue. DFS goes deep first using a stack or recursion.',
  content: {
    score: 2.5,
    maxScore: 4,
    rubricVersion: 1,
    referenceAnswer:
      'Breadth-first search explores level by level using a queue; depth-first search goes deep using a stack.',
    criteria: [
      {
        key: 'bfs',
        description: 'BFS explores level by level using a queue',
        pointsAwarded: 1,
        pointsPossible: 1,
        justification: 'Says BFS goes level by level with a queue.',
        evidenceQuote: 'BFS goes level by level with a queue',
        example: 'BFS visits all the neighbours first, then the next level, using a queue',
      },
      {
        key: 'dfs',
        description: 'DFS goes deep before backtracking, using a stack or recursion',
        pointsAwarded: 1,
        pointsPossible: 1,
        justification: 'Says DFS goes deep first using a stack or recursion.',
        evidenceQuote: 'DFS goes deep first using a stack or recursion',
        example: 'DFS follows one path all the way down and then backtracks',
      },
      {
        key: 'when',
        description: 'Says when to choose each one',
        pointsAwarded: 0.5,
        pointsPossible: 2,
        justification: 'Mentions depth but gives no clear use case for either search.',
        evidenceQuote: null,
        example: 'Use BFS for the shortest path in an unweighted graph, DFS for cycle detection',
      },
    ],
  },
  delivery: {
    wordsPerMinute: 132,
    fillerCount: 2,
    fillerPerMinute: 1.5,
    pauseCount: 3,
    longPauseCount: 1,
    speakingTimeSec: 42,
    observations: ['Your pace was in the usual range for technical explanations.'],
    rulesVersion: 'v3',
    typicalPace: { min: 110, max: 170 },
  },
};

const GRADER_ANSWER = {
  answerId: 'a-1',
  participantCode: 'P03',
  question: {
    title: 'BFS vs DFS',
    prompt: QUESTIONS[0].prompt,
    track: 'DSA' as const,
    keyTerms: ['queue', 'stack', 'recursion'],
  },
  transcript: REPORT.transcript,
  rubric: {
    version: 1,
    maxScore: 2,
    referenceAnswer: REPORT.content.referenceAnswer,
    criteria: [
      {
        key: 'bfs',
        description: 'BFS explores level by level using a queue',
        points: 1,
        acceptablePhrasings: ['BFS visits neighbours first using a queue'],
        commonMisconceptions: ['BFS uses a stack'],
      },
      {
        key: 'dfs',
        description: 'DFS goes deep before backtracking, using a stack or recursion',
        points: 1,
        acceptablePhrasings: ['DFS follows one path down and backtracks'],
        commonMisconceptions: ['DFS always finds the shortest path'],
      },
    ],
  },
  termAudit: null,
};

const RESULTS = {
  counts: { completeAnswers: 3, aiGraded: 3, oneHumanGrade: 1, fullyGraded: 2 },
  meanAbsDiffPct: 12.5,
  meanBiasPct: 5,
  aiHumanExact: 0.75,
  humanHumanExact: 0.8,
  byTrack: [{ track: 'DSA' as const, n: 2, meanAbsDiffPct: 12.5 }],
  points: [
    {
      answerId: 'a-9',
      participantCode: 'P04',
      track: 'DSA' as const,
      questionSlug: 'dsa-bfs-vs-dfs',
      maxScore: 4,
      aiTotal: 3,
      humanTotals: [2.5, 3],
      aiPct: 75,
      humanPct: 68.75,
    },
  ],
};

function overview() {
  return {
    participants: { total: 4, consented: 4, activeLast7Days: 3 },
    rounds: { total: 4, completed: 3, inProgress: 1, abandoned: 0 },
    answers: {
      total: 12,
      byStatus: {
        UPLOADED: 0,
        TRANSCRIBING: 0,
        TRANSCRIBED: 0,
        SCORING: 0,
        COMPLETE: 11,
        FAILED: 1,
      },
    },
    grading: {
      completeAnswers: 11,
      noGrades: 5,
      oneGrade: 4,
      twoGrades: 2,
      graders: [
        { name: 'Grader A', role: 'GRADER' as const, graded: 6, remaining: 5, lastGradedAt: now() },
        { name: 'Grader B', role: 'GRADER' as const, graded: 2, remaining: 9, lastGradedAt: null },
      ],
    },
    questions: { active: 30, total: 30 },
    activity: Array.from({ length: 14 }, (_, i) => ({
      day: new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10),
      answers: i > 10 ? 4 : 0,
    })),
    failed: [
      {
        answerId: 'a-f',
        participantCode: 'P05',
        questionTitle: 'Stacks and queues',
        errorCode: 'TRANSCRIPTION_TIMEOUT',
        attempt: 1,
        updatedAt: now(),
      },
    ],
    recent: [
      {
        answerId: 'a-1',
        participantCode: 'P03',
        questionTitle: 'BFS vs DFS',
        track: 'DSA' as const,
        status: 'COMPLETE' as const,
        createdAt: now(),
      },
    ],
  };
}

const PARTICIPANTS = [
  {
    participantCode: 'P03',
    consentVersion: CONSENT_VERSION,
    consentGivenAt: now(),
    joinedAt: now(),
    lastActiveAt: now(),
    rounds: 1,
    completedRounds: 1,
    answers: 4,
    failedAnswers: 0,
    tracks: ['DSA' as const],
  },
];

const CONSOLE_QUESTIONS = QUESTIONS.map((q) => ({
  slug: q.slug,
  title: q.title,
  track: q.track,
  difficulty: q.difficulty,
  timeLimitSec: q.timeLimitSec,
  isActive: true,
  rubricVersion: 1,
  rubricStatus: 'LOCKED' as const,
  maxScore: 4,
  criteria: 4,
  answers: 1,
}));
