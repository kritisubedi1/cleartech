import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnswerStatus, QuestionSummary } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { mmss, stageIndex, timeCue } from '../lib/answer-progress.ts';
import { useRecorder } from '../lib/useRecorder.ts';
import { CAMERA_MIRROR } from '../lib/features.ts';
import { CameraMirror } from './CameraMirror.tsx';
import { MicHelp } from './MicHelp.tsx';
import { ProcessingSteps } from './ProcessingSteps.tsx';
import { Alert, Badge, Button, Card, LinkButton } from './ui/index.ts';

// what the student sees next to the question, in plain words
const STATUS_TEXT: Record<AnswerStatus, string> = {
  UPLOADED: 'Sent. Waiting to transcribe...',
  TRANSCRIBING: 'Turning your answer into text...',
  TRANSCRIBED: 'Transcribed. Scoring next...',
  SCORING: 'Scoring content and delivery...',
  COMPLETE: 'Answered',
  FAILED: 'Not finished',
};

const minutes = (s: number) =>
  s % 60 === 0 ? `${s / 60} minute${s === 60 ? '' : 's'}` : `${mmss(s)} minutes`;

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

export interface SavedAnswer {
  answerId: string;
  status: AnswerStatus;
}

export function QuestionRecorder({
  sessionId,
  q,
  index,
  total,
  saved,
  onDone,
  onUnsavedChange,
  onSubmitted,
  onComplete,
  inCall = false,
}: {
  sessionId: string;
  q: QuestionSummary;
  index: number;
  total: number;
  /** an answer already sent for this question, so a page refresh keeps its status */
  saved?: SavedAnswer;
  onDone?: (questionId: string) => void;
  onUnsavedChange?: (questionId: string, unsaved: boolean) => void;
  /** the interview call uses these to know when to talk */
  onSubmitted?: (answerId: string) => void;
  onComplete?: (answerId: string) => void;
  /** inside the interview call: the call has its own camera and moves on by itself */
  inCall?: boolean;
}) {
  const rec = useRecorder(q.timeLimitSec);
  const [answerId, setAnswerId] = useState<string | null>(saved?.answerId ?? null);
  const [status, setStatus] = useState<AnswerStatus | null>(saved?.status ?? null);
  const [failure, setFailure] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const sending = useRef(false); // blocks a fast double click before React re-renders
  const recording = rec.state === 'recording';

  // one object URL per recording, freed when it changes (otherwise the player resets on every render)
  const playbackUrl = useMemo(() => (rec.blob ? URL.createObjectURL(rec.blob) : null), [rec.blob]);
  useEffect(() => () => void (playbackUrl && URL.revokeObjectURL(playbackUrl)), [playbackUrl]);

  const unsaved = !answerId && (recording || uploading || rec.blob !== null);
  useEffect(() => onUnsavedChange?.(q.id, unsaved), [unsaved, onUnsavedChange, q.id]);

  useEffect(() => {
    if (status === 'COMPLETE') onDone?.(q.id);
  }, [status, onDone, q.id]);

  useEffect(() => {
    if (status === 'COMPLETE' && answerId) onComplete?.(answerId);
  }, [status, answerId, onComplete]);

  useEffect(() => {
    if (!answerId || status === 'COMPLETE') return;
    let stopped = false;
    const check = async () => {
      try {
        const s = await api.answerStatus(answerId);
        if (stopped) return;
        setStatus(s.status);
        setFailure(s.error);
        setCanRetry(s.canRetry);
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      }
    };
    void check();
    // a failed answer can still be fixed by the facilitator, so keep an eye on it, just less often
    const id = window.setInterval(() => void check(), status === 'FAILED' ? 5000 : 1500);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [answerId, status]);

  async function submit() {
    if (!rec.blob || sending.current) return;
    sending.current = true;
    setError(null);
    setUploading(true);
    try {
      const r = await api.uploadAnswer(sessionId, q.id, rec.blob);
      setAnswerId(r.answerId);
      setStatus(r.status);
      rec.reset();
      onSubmitted?.(r.answerId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
      sending.current = false;
    }
  }

  async function tryAgain() {
    if (!answerId) return;
    setRetrying(true);
    setError(null);
    try {
      const r = await api.retryAnswer(answerId);
      setStatus(r.status);
      setFailure(null);
      setCanRetry(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRetrying(false);
    }
  }

  function recordAgain() {
    setAnswerId(null);
    setStatus(null);
    setFailure(null);
    setCanRetry(false);
    setError(null);
    rec.reset();
  }

  const secondsLeft = q.timeLimitSec - rec.elapsed;
  const phase = uploading ? 'UPLOADING' : status;
  const processing = phase !== null && phase !== 'COMPLETE' && phase !== 'FAILED';
  // every card has the same buttons, so add the question number for screen readers
  const which = `question ${index + 1}`;
  const recordText = rec.state === 'stopped' ? 'Record again' : 'Start recording';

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
        {status && (
          <Badge tone={status === 'COMPLETE' ? 'success' : status === 'FAILED' ? 'danger' : 'info'}>
            {STATUS_TEXT[status]}
          </Badge>
        )}
      </div>
      <h2 id={`q-${q.id}`}>{q.title}</h2>
      <p className="prompt">{q.prompt}</p>

      {CAMERA_MIRROR && !inCall && !answerId && (
        <CameraMirror recording={recording} label={`question ${index + 1}`} />
      )}

      {!answerId && (
        <div className="recorder">
          {recording ? (
            <>
              <Button
                variant="danger"
                className="btn-icon"
                onClick={rec.stop}
                aria-label={`Stop recording, ${which}`}
              >
                <StopIcon />
                Stop recording
              </Button>
              <span className="rec-status">
                <span className="rec-dot" aria-hidden="true" />
                Recording
              </span>
              <span
                className={secondsLeft <= 30 ? 'countdown countdown-low' : 'countdown'}
                role="timer"
                aria-label={`${mmss(secondsLeft)} left`}
              >
                {mmss(secondsLeft)} left
              </span>
              <span className="sr-only" role="status">
                {timeCue(secondsLeft)}
              </span>
            </>
          ) : (
            <Button
              variant={rec.blob ? 'secondary' : 'primary'}
              className="btn-icon"
              onClick={rec.start}
              disabled={uploading}
              aria-label={`${recordText}, ${which}`}
            >
              <MicIcon />
              {recordText}
            </Button>
          )}
          {playbackUrl && rec.state === 'stopped' && (
            <>
              <audio controls src={playbackUrl} aria-label={`Your recording, ${which}`} />
              <Button
                variant="primary"
                onClick={submit}
                busy={uploading}
                busyText="Sending..."
                aria-label={uploading ? undefined : `Submit answer, ${which}`}
              >
                Submit answer
              </Button>
            </>
          )}
          {rec.state === 'idle' && (
            <span className="muted small">
              You have {minutes(q.timeLimitSec)}. Find a quiet spot. You can listen back before you
              submit.
            </span>
          )}
        </div>
      )}

      {rec.timedOut && rec.state === 'stopped' && !answerId && (
        <Alert tone="info">
          Time's up, so we stopped the recording at {mmss(q.timeLimitSec)}. Listen back, then submit
          it or record again.
        </Alert>
      )}

      {processing && (
        <>
          <ProcessingSteps current={stageIndex(phase)} />
          <p className="muted small">
            {inCall
              ? 'This usually takes under a minute. The interviewer will carry on when it is done.'
              : 'This usually takes under a minute. You can start the next question while you wait.'}
          </p>
        </>
      )}
      {offline && processing && (
        <p className="muted small" role="status">
          We're having trouble reaching the server. Your answer is saved, and we'll keep checking.
        </p>
      )}

      {/* read out status changes while the answer is processed */}
      <p className="sr-only" role="status">
        {status ? STATUS_TEXT[status] : ''}
      </p>

      {status === 'FAILED' && (
        <>
          <Alert tone="error" title="This answer didn't finish">
            {failure ?? 'Something went wrong while processing your answer.'}
          </Alert>
          <div className="row">
            {canRetry && (
              <Button
                variant="primary"
                onClick={tryAgain}
                busy={retrying}
                busyText="Trying again..."
              >
                Try again
              </Button>
            )}
            <Button
              variant={canRetry ? 'secondary' : 'primary'}
              onClick={recordAgain}
              aria-label={`Record again, ${which}`}
            >
              Record again
            </Button>
          </div>
        </>
      )}
      {status === 'COMPLETE' && answerId && !inCall && (
        <LinkButton
          variant="primary"
          to={`/report/${answerId}`}
          aria-label={`View report, ${which}`}
        >
          View report
        </LinkButton>
      )}
      {rec.problem && <MicHelp problem={rec.problem} />}
      {error && <Alert tone="error">{error}</Alert>}
    </Card>
  );
}
