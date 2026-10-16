import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AnswerStatus, QuestionSummary } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { useRecorder } from '../lib/useRecorder.ts';

const STATUS_TEXT: Record<AnswerStatus, string> = {
  UPLOADED: 'Uploaded',
  TRANSCRIBING: 'Transcribing your answer...',
  TRANSCRIBED: 'Transcribed',
  SCORING: 'Scoring content and delivery...',
  COMPLETE: 'Done',
  FAILED: 'Something went wrong',
};

export function QuestionRecorder({
  sessionId,
  q,
  index,
}: {
  sessionId: string;
  q: QuestionSummary;
  index: number;
}) {
  const rec = useRecorder(q.timeLimitSec);
  const [answerId, setAnswerId] = useState<string | null>(null);
  const [status, setStatus] = useState<AnswerStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!answerId || status === 'COMPLETE') return;
    const id = window.setInterval(async () => {
      try {
        const s = await api.answerStatus(answerId);
        setStatus(s.status);
        setError(s.error);
      } catch (e) {
        setError(errorMessage(e));
      }
    }, 1500);
    return () => window.clearInterval(id);
  }, [answerId, status]);

  async function submit() {
    if (!rec.blob) return;
    setError(null);
    try {
      const r = await api.uploadAnswer(sessionId, q.id, rec.blob);
      setAnswerId(r.answerId);
      setStatus(r.status);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <article className="card">
      <p className="eyebrow">Question {index + 1}</p>
      <h2>{q.title}</h2>
      <p className="prompt">{q.prompt}</p>

      {!answerId && (
        <div className="row">
          {rec.state !== 'recording' ? (
            <button onClick={rec.start}>
              {rec.state === 'stopped' ? 'Record again' : 'Start recording'}
            </button>
          ) : (
            <button className="danger" onClick={rec.stop}>
              Stop ({mmss(rec.elapsed)} / {mmss(q.timeLimitSec)})
            </button>
          )}
          {rec.blob && rec.state === 'stopped' && (
            <>
              <audio controls src={URL.createObjectURL(rec.blob)} />
              <button className="primary" onClick={submit}>
                Submit answer
              </button>
            </>
          )}
        </div>
      )}

      {status && <p className="status">{STATUS_TEXT[status]}</p>}
      {status === 'FAILED' && (
        <button
          onClick={() => {
            setAnswerId(null);
            setStatus(null);
            setError(null);
          }}
        >
          Record again
        </button>
      )}
      {status === 'COMPLETE' && answerId && (
        <Link className="button primary" to={`/report/${answerId}`}>
          View report
        </Link>
      )}
      {(error || rec.error) && <p className="error">{error ?? rec.error}</p>}
    </article>
  );
}
