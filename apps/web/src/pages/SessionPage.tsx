import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { TRACK_LABELS, type SessionResponse } from '@cleartech/shared';
import { QuestionRecorder } from '../components/QuestionRecorder.tsx';
import { EmptyState, ErrorState, LinkButton, Page, usePageTitle } from '../components/ui/index.ts';

export function SessionPage() {
  const { sessionId = '' } = useParams();
  const [done, setDone] = useState<Set<string>>(new Set());
  const markDone = useCallback((id: string) => setDone((d) => new Set(d).add(id)), []);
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
  const session = JSON.parse(raw) as SessionResponse;
  const total = session.questions.length;

  return (
    <Page title={TRACK_LABELS[session.track]} eyebrow="Practice interview">
      {total > 0 && (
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
      {session.questions.map((q, i) => (
        <QuestionRecorder
          key={q.id}
          sessionId={sessionId}
          q={q}
          index={i}
          total={total}
          onDone={markDone}
        />
      ))}
    </Page>
  );
}
