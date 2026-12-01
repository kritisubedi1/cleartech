import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { TRACK_LABELS, type SessionResponse } from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { latestAnswerPerQuestion } from '../lib/answer-progress.ts';
import { useLeaveWarning } from '../lib/useLeaveWarning.ts';
import { QuestionRecorder, type SavedAnswer } from '../components/QuestionRecorder.tsx';
import { InterviewCall } from '../components/InterviewCall.tsx';
import { INTERVIEW_CALL } from '../lib/features.ts';
import {
  Alert,
  Card,
  EmptyState,
  ErrorState,
  LinkButton,
  Loading,
  Page,
  usePageTitle,
} from '../components/ui/index.ts';

const LEAVE_MESSAGE =
  "You have a recording you haven't submitted. If you leave now, it will be lost. Leave anyway?";

export function SessionPage() {
  const { sessionId = '' } = useParams();
  usePageTitle('Practice interview');
  const raw = sessionStorage.getItem(`session:${sessionId}`);
  if (!raw)
    return (
      <ErrorState
        title="Session not found"
        message="This session isn't open in this tab. Start a new one from the home page."
        action={<LinkButton to="/">Go to the home page</LinkButton>}
      />
    );
  return <Session sessionId={sessionId} session={JSON.parse(raw) as SessionResponse} />;
}

function Session({ sessionId, session }: { sessionId: string; session: SessionResponse }) {
  const [done, setDone] = useState<Set<string>>(new Set());
  const [unsaved, setUnsaved] = useState<Set<string>>(new Set());
  // answers already sent, so a refresh shows where each question is up to
  const [saved, setSaved] = useState<Map<string, SavedAnswer> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const markDone = useCallback((id: string) => setDone((d) => new Set(d).add(id)), []);
  const markUnsaved = useCallback(
    (id: string, isUnsaved: boolean) =>
      setUnsaved((u) => {
        if (u.has(id) === isUnsaved) return u;
        const next = new Set(u);
        if (isUnsaved) next.add(id);
        else next.delete(id);
        return next;
      }),
    [],
  );
  useLeaveWarning(unsaved.size > 0, LEAVE_MESSAGE);

  useEffect(() => {
    api.session(sessionId).then(
      (detail) => setSaved(latestAnswerPerQuestion(detail.answers)),
      () => {
        setLoadFailed(true);
        setSaved(new Map());
      },
    );
  }, [sessionId]);

  const total = session.questions.length;
  // with the interview call switched on, students can still choose the plain recorder
  const [plain, setPlain] = useState(false);
  const callOn = INTERVIEW_CALL && !plain;

  return (
    <Page title={TRACK_LABELS[session.track]} eyebrow="Practice interview">
      {total > 0 && !callOn && (
        <div className="progress">
          <span>
            {done.size} of {total} answered
          </span>
          <div
            className="progress-bar"
            role="progressbar"
            aria-label="Questions answered"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done.size}
          >
            <span style={{ width: `${(done.size / total) * 100}%` }} />
          </div>
        </div>
      )}
      {total === 0 && (
        <EmptyState
          title="No questions yet"
          message="There are no questions for this topic yet. Try another one."
          action={<LinkButton to="/">Pick another topic</LinkButton>}
        />
      )}
      {loadFailed && (
        <Alert tone="warning">
          We couldn't check which questions you already answered. If you answered some before
          refreshing, they're still saved.
        </Alert>
      )}
      {saved === null && total > 0 ? (
        <Loading text="Loading your answers..." />
      ) : callOn && saved && total > 0 ? (
        <InterviewCall
          sessionId={sessionId}
          session={session}
          saved={saved}
          onUnsavedChange={markUnsaved}
          onPlain={() => setPlain(true)}
        />
      ) : (
        session.questions.map((q, i) => (
          <QuestionRecorder
            key={q.id}
            sessionId={sessionId}
            q={q}
            index={i}
            total={total}
            saved={saved?.get(q.id)}
            onDone={markDone}
            onUnsavedChange={markUnsaved}
          />
        ))
      )}
      {done.size > 0 && !callOn && (
        <Card className="session-end">
          <div>
            <h2>{done.size === total ? 'All questions answered' : 'Your results so far'}</h2>
            <p className="muted">
              See your scores for every answered question together, with delivery shown separately.
            </p>
          </div>
          <LinkButton
            variant={done.size === total ? 'primary' : 'secondary'}
            to={`/session/${sessionId}/summary`}
          >
            See session summary
          </LinkButton>
        </Card>
      )}
    </Page>
  );
}
