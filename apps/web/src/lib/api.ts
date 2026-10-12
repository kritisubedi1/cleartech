import {
  ApiErrorSchema,
  defaultErrorCode,
  type AnswerReport,
  type AnswerStatusResponse,
  type CompleteSessionResponse,
  type ErrorCode,
  type ErrorDetail,
  type GraderSummary,
  type GradingQueueItem,
  type HumanGradeRequest,
  type HumanGradeResponse,
  type QuestionSummary,
  type SessionDetailResponse,
  type SessionResponse,
  type StartSessionRequest,
  type Track,
} from '@cleartech/shared';

export type { GradingQueueItem };

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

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
    res = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiRequestError(
      0,
      'NETWORK_ERROR',
      'Could not reach the ClearTech server. Check your connection and try again.',
    );
  }
  if (!res.ok) {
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
  questions: (track?: Track) =>
    http<QuestionSummary[]>(`/questions${track ? `?track=${encodeURIComponent(track)}` : ''}`),
  startSession: (req: StartSessionRequest) => http<SessionResponse>('/sessions', json(req)),
  session: (sessionId: string) => http<SessionDetailResponse>(`/sessions/${sessionId}`),
  completeSession: (sessionId: string) =>
    http<CompleteSessionResponse>(`/sessions/${sessionId}/complete`, { method: 'POST' }),

  uploadAnswer(sessionId: string, questionId: string, audio: Blob) {
    const fd = new FormData();
    fd.append('audio', audio, `answer.${audio.type.includes('ogg') ? 'ogg' : 'webm'}`);
    return http<AnswerStatusResponse>(`/sessions/${sessionId}/questions/${questionId}/answers`, {
      method: 'POST',
      body: fd,
    });
  },

  answerStatus: (answerId: string) => http<AnswerStatusResponse>(`/answers/${answerId}/status`),
  report: (answerId: string) => http<AnswerReport>(`/answers/${answerId}/report`),

  // ---- grader (admin token) ----
  graders: (token: string) =>
    http<GraderSummary[]>('/admin/graders', {
      headers: { Authorization: `Bearer ${token}` },
    }),
  gradingQueue: (token: string, graderId: string) =>
    http<GradingQueueItem[]>(`/admin/grading-queue?graderId=${encodeURIComponent(graderId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  submitHumanGrade: (token: string, answerId: string, body: HumanGradeRequest) =>
    http<HumanGradeResponse>(
      `/admin/answers/${answerId}/human-grades`,
      json(body, { Authorization: `Bearer ${token}` }),
    ),
};
