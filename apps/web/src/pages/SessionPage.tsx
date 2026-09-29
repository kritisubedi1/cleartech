import { useParams } from 'react-router-dom';
import { TRACK_LABELS, type SessionResponse } from '@cleartech/shared';
import { QuestionRecorder } from '../components/QuestionRecorder.tsx';

export function SessionPage() {
  const { sessionId = '' } = useParams();
  const raw = sessionStorage.getItem(`session:${sessionId}`);
  if (!raw) return <p className="card">Session not found in this tab. Start a new one from the home page.</p>;
  const session = JSON.parse(raw) as SessionResponse;

  return (
    <div className="stack">
      <h1>{TRACK_LABELS[session.track]}</h1>
      {session.questions.length === 0 && <p className="card">No questions are available for this track yet.</p>}
      {session.questions.map((q, i) => (
        <QuestionRecorder key={q.id} sessionId={sessionId} q={q} index={i} />
      ))}
    </div>
  );
}
