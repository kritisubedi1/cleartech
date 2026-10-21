import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { TRACK_LABELS, type GraderQueueResponse } from '@cleartech/shared';
import { ApiRequestError, api, errorMessage } from '../lib/api.ts';
import {
  Alert,
  Badge,
  EmptyState,
  ErrorState,
  LinkButton,
  Loading,
  Page,
} from '../components/ui/index.ts';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/**
 * Evaluator home (CT-19): the answers this evaluator still has to grade.
 * Only participant codes are shown, and no scores of any kind.
 */
export function GraderPage() {
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved === true;
  const [data, setData] = useState<GraderQueueResponse | null>(null);
  const [error, setError] = useState<{ forbidden: boolean; text: string } | null>(null);

  useEffect(() => {
    api.graderQueue().then(setData, (e) =>
      setError({
        forbidden: e instanceof ApiRequestError && e.status === 403,
        text: errorMessage(e),
      }),
    );
  }, []);

  if (error)
    return (
      <Page title="Blind grading">
        <ErrorState
          title={error.forbidden ? 'This page is for evaluators' : 'Could not load your answers'}
          message={
            error.forbidden
              ? 'Your account is a student account. If you are on the grading team, ask the project lead to add you as an evaluator.'
              : error.text
          }
          action={<LinkButton to="/">Go to the home page</LinkButton>}
        />
      </Page>
    );
  if (!data) return <Loading />;

  const total = data.graded + data.remaining;

  return (
    <Page
      title="Blind grading"
      intro="Score each answer against its rubric. You won't see the AI's score or the other evaluator's score, so your marks stay independent."
    >
      {justSaved && <Alert tone="success">Grade saved.</Alert>}
      {total > 0 && (
        <div className="progress">
          <span>
            {data.graded} of {total} graded
          </span>
          <div
            className="progress-bar"
            role="progressbar"
            aria-label="Answers graded"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={data.graded}
          >
            <span style={{ width: `${(data.graded / total) * 100}%` }} />
          </div>
        </div>
      )}

      {data.items.length === 0 ? (
        <EmptyState
          title={total === 0 ? 'Nothing to grade yet' : 'All done'}
          message={
            total === 0
              ? 'Answers appear here once students have finished them.'
              : 'You have graded every finished answer. New ones will appear here.'
          }
        />
      ) : (
        <>
          <Alert tone="info">
            Grade in any order. Each answer shows the participant code only, never a name.
          </Alert>
          <ul className="grade-list">
            {data.items.map((a) => (
              <li key={a.answerId}>
                <div>
                  <div className="grade-list-meta">
                    <Badge>{a.participantCode}</Badge>
                    <span className="muted small">
                      {TRACK_LABELS[a.track]} · {dateFmt.format(new Date(a.submittedAt))}
                    </span>
                  </div>
                  <strong>{a.questionTitle}</strong>
                </div>
                <LinkButton size="sm" variant="primary" to={`/grader/${a.answerId}`}>
                  Grade
                </LinkButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}
