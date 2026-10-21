import { useEffect, useState } from 'react';
import type { AnswerStatus, QuestionSummary } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { useRecorder } from '../lib/useRecorder.ts';
import { MicHelp } from './MicHelp.tsx';
import { Alert, Badge, Button, Card, LinkButton } from './ui/index.ts';

const STATUS: Record<AnswerStatus, { text: string; tone: 'info' | 'success' | 'danger' }> = {
  UPLOADED: { text: 'Uploaded', tone: 'info' },
  TRANSCRIBING: { text: 'Transcribing your answer...', tone: 'info' },
  TRANSCRIBED: { text: 'Transcribed', tone: 'info' },
  SCORING: { text: 'Scoring content and delivery...', tone: 'info' },
  COMPLETE: { text: 'Answered', tone: 'success' },
  FAILED: { text: 'Something went wrong', tone: 'danger' },
};

const minutes = (s: number) =>
  s % 60 === 0 ? `${s / 60} minute${s === 60 ? '' : 's'}` : `${mmss(s)} minutes`;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}

export function QuestionRecorder({
  sessionId,
  q,
  index,
  total,
  onDone,
}: {
  sessionId: string;
  q: QuestionSummary;
  index: number;
  total: number;
  onDone?: (questionId: string) => void;
}) {
  const rec = useRecorder(q.timeLimitSec);
  const [answerId, setAnswerId] = useState<string | null>(null);
  const [status, setStatus] = useState<AnswerStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recording = rec.state === 'recording';

  useEffect(() => {
    if (status === 'COMPLETE') onDone?.(q.id);
  }, [status, onDone, q.id]);

  useEffect(() => {
    // Keep polling a FAILED answer too: an admin retry can bring it back to life.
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
    setBusy(true);
    try {
      const r = await api.uploadAnswer(sessionId, q.id, rec.blob);
      setAnswerId(r.answerId);
      setStatus(r.status);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      as="article"
      className={recording ? 'question-card is-recording' : 'question-card'}
      aria-labelledby={`q-${q.id}`}
    >
      <div className="question-meta">
        <Badge>
          Question {index + 1} of {total}
        </Badge>
        <Badge>{minutes(q.timeLimitSec)}</Badge>
        {status && <Badge tone={STATUS[status].tone}>{STATUS[status].text}</Badge>}
      </div>
      <h2 id={`q-${q.id}`}>{q.title}</h2>
      <p className="prompt">{q.prompt}</p>

      {!answerId && (
        <div className="recorder">
          {recording ? (
            <>
              <Button variant="danger" className="btn-icon" onClick={rec.stop}>
                <StopIcon />
                Stop recording
              </Button>
              <span className="rec-status" role="status">
                <span className="rec-dot" aria-hidden="true" />
                Recording {mmss(rec.elapsed)} of {mmss(q.timeLimitSec)}
              </span>
            </>
          ) : (
            <Button
              variant={rec.blob ? 'secondary' : 'primary'}
              className="btn-icon"
              onClick={rec.start}
            >
              <MicIcon />
              {rec.state === 'stopped' ? 'Record again' : 'Start recording'}
            </Button>
          )}
          {rec.blob && rec.state === 'stopped' && (
            <>
              <audio controls src={URL.createObjectURL(rec.blob)} aria-label="Your recording" />
              <Button variant="primary" onClick={submit} busy={busy} busyText="Sending...">
                Submit answer
              </Button>
            </>
          )}
          {rec.state === 'idle' && (
            <span className="muted small">
              Find a quiet spot. You can listen back before you submit.
            </span>
          )}
        </div>
      )}

      {/* read out status changes while the answer is processed */}
      <p className="sr-only" role="status">
        {status ? STATUS[status].text : ''}
      </p>
      {status === 'FAILED' && (
        <Button
          variant="secondary"
          onClick={() => {
            setAnswerId(null);
            setStatus(null);
            setError(null);
          }}
        >
          Record again
        </Button>
      )}
      {status === 'COMPLETE' && answerId && (
        <LinkButton variant="primary" to={`/report/${answerId}`}>
          View report
        </LinkButton>
      )}
      {rec.problem && <MicHelp problem={rec.problem} />}
      {error && <Alert tone="error">{error}</Alert>}
    </Card>
  );
}
