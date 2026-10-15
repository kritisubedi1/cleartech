import { useEffect, useState } from 'react';
import type { AnswerStatus, QuestionSummary } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { useRecorder } from '../lib/useRecorder.ts';
import { Alert, Badge, Button, Card, LinkButton } from './ui/index.ts';

const STATUS: Record<AnswerStatus, { text: string; tone: 'info' | 'success' | 'danger' }> = {
  UPLOADED: { text: 'Uploaded', tone: 'info' },
  TRANSCRIBING: { text: 'Transcribing your answer...', tone: 'info' },
  TRANSCRIBED: { text: 'Transcribed', tone: 'info' },
  SCORING: { text: 'Scoring content and delivery...', tone: 'info' },
  COMPLETE: { text: 'Done', tone: 'success' },
  FAILED: { text: 'Something went wrong', tone: 'danger' },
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
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!answerId || status === 'COMPLETE' || status === 'FAILED') return;
    const id = window.setInterval(async () => {
      try {
        const s = await api.answerStatus(answerId);
        setStatus(s.status);
        if (s.error) setError(s.error);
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

  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <Card as="article" aria-labelledby={`q-${q.id}`}>
      <p className="eyebrow">Question {index + 1}</p>
      <h2 id={`q-${q.id}`}>{q.title}</h2>
      <p className="prompt">{q.prompt}</p>

      {!answerId && (
        <div className="row">
          {rec.state !== 'recording' ? (
            <Button onClick={rec.start}>
              {rec.state === 'stopped' ? 'Record again' : 'Start recording'}
            </Button>
          ) : (
            <Button variant="danger" onClick={rec.stop}>
              Stop ({mmss(rec.elapsed)} / {mmss(q.timeLimitSec)})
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
        </div>
      )}

      {/* read out status changes while the answer is processed */}
      <div role="status">
        {status && <Badge tone={STATUS[status].tone}>{STATUS[status].text}</Badge>}
      </div>
      {status === 'COMPLETE' && answerId && (
        <LinkButton variant="primary" to={`/report/${answerId}`}>
          View report
        </LinkButton>
      )}
      {(error || rec.error) && <Alert tone="error">{error ?? rec.error}</Alert>}
    </Card>
  );
}
