import { useParams } from 'react-router-dom';
import { TRACK_LABELS, type SessionResponse } from '@cleartech/shared';
import { QuestionRecorder } from '../components/QuestionRecorder.tsx';
import { EmptyState, ErrorState, LinkButton, Page } from '../components/ui/index.ts';

export function SessionPage() {
  const { sessionId = '' } = useParams();
  const raw = sessionStorage.getItem(`session:${sessionId}`);
  if (!raw)
    return (
      <ErrorState
        title="Session not found"
        message="This session isn't open in this tab. Start a new one from the home page."
        action={<LinkButton to="/">Go to home page</LinkButton>}
      />
    );
  const session = JSON.parse(raw) as SessionResponse;

  return (
    <Page title={TRACK_LABELS[session.track]} eyebrow="Practice interview">
      {session.questions.length === 0 && (
        <EmptyState
          title="No questions yet"
          message="There are no questions for this track yet. Try another track."
          action={<LinkButton to="/">Pick another track</LinkButton>}
        />
      )}
      {session.questions.map((q, i) => (
        <QuestionRecorder key={q.id} sessionId={sessionId} q={q} index={i} />
      ))}
    </Page>
  );
}
