import type {
  AnswerReport, AnswerStatusResponse, HumanGradeRequest, SessionResponse, StartSessionRequest, Track,
} from '@cleartech/shared';

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status}: ${body || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

const json = (body: unknown, extra: HeadersInit = {}): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...extra },
  body: JSON.stringify(body),
});

export const api = {
  startSession: (req: StartSessionRequest) => http<SessionResponse>('/sessions', json(req)),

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
    http<Array<{ id: string; displayName: string | null; email: string | null }>>('/admin/graders', {
      headers: { Authorization: `Bearer ${token}` },
    }),
  gradingQueue: (token: string, graderId: string) =>
    http<GradingQueueItem[]>(`/admin/grading-queue?graderId=${encodeURIComponent(graderId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  submitHumanGrade: (token: string, answerId: string, body: HumanGradeRequest) =>
    http<{ id: string; totalScore: number }>(
      `/admin/answers/${answerId}/human-grades`,
      json(body, { Authorization: `Bearer ${token}` }),
    ),
};

export interface GradingQueueItem {
  id: string;
  question: { slug: string; title: string; prompt: string; track: Track };
  transcript: { text: string } | null;
  rubric: {
    version: number;
    maxScore: number;
    referenceAnswer: string;
    criteria: Array<{
      key: string;
      description: string;
      points: number;
      acceptablePhrasings: string[];
      commonMisconceptions: string[];
    }>;
  };
}
