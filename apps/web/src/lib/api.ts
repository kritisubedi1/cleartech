import {
  ApiErrorSchema,
  defaultErrorCode,
  type AnswerReport,
  type AnswerStatusResponse,
  type AuthSessionResponse,
  CONSENT_VERSION,
  type ProfileResponse,
  type CompleteSessionResponse,
  type ConsoleOverview,
  type ConsoleParticipant,
  type ConsoleQuestion,
  type ErrorCode,
  type ErrorDetail,
  type FollowUpQuestionResponse,
  type FollowUpReplyResponse,
  type ResumeQuestionsResponse,
  type ResumeReplyResponse,
  type ResumeFeedbackRequest,
  type ResumeFeedbackResponse,
  type ResumeTurn,
  type InterviewerStyle,
  type ProgressResponse,
  type GraderAnswer,
  type GraderQueueResponse,
  type HumanGradeRequest,
  type HumanGradeResponse,
  type QuestionSummary,
  type RequestCodeResponse,
  type ResultsSummary,
  type SessionDetailResponse,
  type SessionResponse,
  type StartSessionRequest,
  type TermAuditRequest,
  type TermAuditResponse,
  type Track,
} from '@cleartech/shared';
import { recordingExtension } from './microphone.ts';

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

// Fired when a logged-in call comes back 401, so the app can send the user to the login page.
export const UNAUTHORIZED_EVENT = 'cleartech:unauthorized';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';
  readonly requestId: string | null;
  readonly details: ErrorDetail[];

  constructor(
    status: number,
    code: ErrorCode | 'NETWORK_ERROR',
    message: string,
    requestId: string | null = null,
    details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    // credentials: 'include' sends the login cookie to the API
    res = await fetch(`${BASE}${path}`, { credentials: 'include', ...init });
  } catch {
    throw new ApiRequestError(
      0,
      'NETWORK_ERROR',
      'Could not reach the ClearTech server. Check your connection and try again.',
    );
  }
  if (!res.ok) {
    // logged-in routes only; /auth/* handles its own 401s
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    const parsed = ApiErrorSchema.safeParse(await res.json().catch(() => null));
    if (parsed.success) {
      const e = parsed.data.error;
      throw new ApiRequestError(res.status, e.code, e.message, e.requestId, e.details ?? []);
    }
    throw new ApiRequestError(
      res.status,
      defaultErrorCode(res.status),
      res.statusText || 'Unexpected server error',
      res.headers.get('X-Request-Id'),
    );
  }
  return res.json() as Promise<T>;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiRequestError) return e.message;
  return e instanceof Error ? e.message : String(e);
}

const json = (body: unknown, extra: HeadersInit = {}): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...extra },
  body: JSON.stringify(body),
});

export const api = {
  // ---- login ----
  requestCode: (email: string) => http<RequestCodeResponse>('/auth/request-code', json({ email })),
  verifyCode: (email: string, code: string) =>
    http<AuthSessionResponse>('/auth/verify-code', json({ email, code })),
  me: () => http<AuthSessionResponse>('/auth/me'),
  logout: () => http<{ ok: true }>('/auth/logout', { method: 'POST' }),

  // ---- participant ----
  profile: () => http<ProfileResponse>('/me'),
  acceptConsent: () => http<ProfileResponse>('/me/consent', json({ version: CONSENT_VERSION })),

  questions: (track?: Track) =>
    http<QuestionSummary[]>(`/questions${track ? `?track=${encodeURIComponent(track)}` : ''}`),
  startSession: (req: StartSessionRequest) => http<SessionResponse>('/sessions', json(req)),
  session: (sessionId: string) => http<SessionDetailResponse>(`/sessions/${sessionId}`),
  completeSession: (sessionId: string) =>
    http<CompleteSessionResponse>(`/sessions/${sessionId}/complete`, { method: 'POST' }),

  uploadAnswer(sessionId: string, questionId: string, audio: Blob) {
    const fd = new FormData();
    fd.append('audio', audio, `answer.${recordingExtension(audio.type)}`);
    return http<AnswerStatusResponse>(`/sessions/${sessionId}/questions/${questionId}/answers`, {
      method: 'POST',
      body: fd,
    });
  },

  answerStatus: (answerId: string) => http<AnswerStatusResponse>(`/answers/${answerId}/status`),
  // only works after a temporary failure (canRetry); the API re-runs the saved recording
  retryAnswer: (answerId: string) =>
    http<AnswerStatusResponse>(`/answers/${answerId}/retry`, { method: 'POST' }),
  report: (answerId: string) => http<AnswerReport>(`/answers/${answerId}/report`),
  progress: () => http<ProgressResponse>('/me/progress'),

  // ---- interview call (practice only): one follow-up per answer, never stored or graded ----
  followUp: (answerId: string, style: InterviewerStyle) =>
    http<FollowUpQuestionResponse>(`/answers/${answerId}/follow-up`, json({ style })),
  followUpReply(answerId: string, followUp: string, style: InterviewerStyle, audio: Blob) {
    const fd = new FormData();
    fd.append('followUp', followUp);
    fd.append('style', style);
    fd.append('audio', audio, `reply.${recordingExtension(audio.type)}`);
    return http<FollowUpReplyResponse>(`/answers/${answerId}/follow-up/reply`, {
      method: 'POST',
      body: fd,
    });
  },

  // resume questions at the end of the call: the cleaned text is sent once and never stored
  resumeQuestions: (resumeText: string, track: Track | undefined, style: InterviewerStyle) =>
    http<ResumeQuestionsResponse>(
      '/interview-call/resume/questions',
      json({ resumeText, track, style }),
    ),
  resumeReply(
    reply: {
      question: string;
      resumeText: string;
      turns: ResumeTurn[];
      canFollowUp: boolean;
      style: InterviewerStyle;
    },
    audio: Blob,
  ) {
    const fd = new FormData();
    fd.append('question', reply.question);
    fd.append('resumeText', reply.resumeText);
    fd.append('turns', JSON.stringify(reply.turns));
    fd.append('canFollowUp', String(reply.canFollowUp));
    fd.append('style', reply.style);
    fd.append('audio', audio, `reply.${recordingExtension(audio.type)}`);
    return http<ResumeReplyResponse>('/interview-call/resume/reply', { method: 'POST', body: fd });
  },

  resumeFeedback: (body: ResumeFeedbackRequest) =>
    http<ResumeFeedbackResponse>('/interview-call/resume/feedback', json(body)),

  // ---- evaluator screen (CT-19): same login cookie, GRADER accounts only ----
  graderQueue: () => http<GraderQueueResponse>('/grader/queue'),
  graderAnswer: (answerId: string) => http<GraderAnswer>(`/grader/answers/${answerId}`),
  submitGrade: (answerId: string, body: HumanGradeRequest) =>
    http<HumanGradeResponse>(`/grader/answers/${answerId}/grade`, json(body)),
  saveTermAudit: (answerId: string, body: TermAuditRequest) =>
    http<TermAuditResponse>(`/grader/answers/${answerId}/term-audit`, json(body)),

  // ---- results (ADMIN only): AI vs human agreement on fully graded answers ----
  results: () => http<ResultsSummary>('/results/summary'),

  // ---- admin console (ADMIN only, read only) ----
  consoleOverview: () => http<ConsoleOverview>('/console/overview'),
  consoleParticipants: () => http<ConsoleParticipant[]>('/console/participants'),
  consoleQuestions: () => http<ConsoleQuestion[]>('/console/questions'),

  /** Download one of the research CSVs with the login cookie, then save it as a file. */
  async downloadExport(name: 'criterion-scores' | 'answers' | 'delivery') {
    let res: Response;
    try {
      res = await fetch(`${BASE}/console/export/${name}.csv`, { credentials: 'include' });
    } catch {
      throw new ApiRequestError(0, 'NETWORK_ERROR', 'Could not reach the ClearTech server.');
    }
    if (!res.ok) {
      if (res.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      const parsed = ApiErrorSchema.safeParse(await res.json().catch(() => null));
      throw new ApiRequestError(
        res.status,
        parsed.success ? parsed.data.error.code : defaultErrorCode(res.status),
        parsed.success ? parsed.data.error.message : 'The download failed.',
      );
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `cleartech-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
