import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { TRACK_LABELS, TRACKS, type GraderQueueResponse, type Track } from '@cleartech/shared';
import { ApiRequestError, api, errorMessage } from '../lib/api.ts';
import { TRACK_CLASS, TRACK_SHORT } from '../lib/tracks.ts';
import { ShieldIcon } from '../components/icons.tsx';
import {
  Alert,
  ErrorState,
  LinkButton,
  Loading,
  Page,
  usePageTitle,
} from '../components/ui/index.ts';

const dayFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

/**
 * Evaluator home (CT-19): the answers this evaluator still has to grade.
 * Only participant codes are shown, and no scores of any kind.
 */
export function GraderPage() {
  usePageTitle('Grading queue');
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved === true;
  const [data, setData] = useState<GraderQueueResponse | null>(null);
  const [error, setError] = useState<{ forbidden: boolean; text: string } | null>(null);
  const [topic, setTopic] = useState<Track | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    api.graderQueue().then(setData, (e) =>
      setError({
        forbidden: e instanceof ApiRequestError && e.status === 403,
        text: errorMessage(e),
      }),
    );
  }, []);

  const items = data?.items;
  const perTopic = useMemo(() => {
    const out = { DSA: 0, COMPLEXITY: 0, OOD: 0, SYSTEMS: 0 } as Record<Track, number>;
    for (const a of items ?? []) out[a.track] += 1;
    return out;
  }, [items]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (a) =>
        (topic === 'ALL' || a.track === topic) &&
        (!q ||
          a.participantCode.toLowerCase().includes(q) ||
          a.questionTitle.toLowerCase().includes(q)),
    );
  }, [items, topic, query]);

  if (error)
    return (
      <Page title="Grading queue">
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
  if (!data) return <Loading text="Loading your queue..." />;

  const total = data.graded + data.remaining;
  const done = total > 0 ? data.graded / total : 0;
  const next = data.items[0];

  return (
    <div className="gd">
      <header className="gd-head">
        <div>
          <h1>Grading queue</h1>
          <p>
            Score each answer against its rubric. You won't see the AI's score or the other grader's
            marks, so your grades stay independent.
          </p>
        </div>
        <p className="gd-blind">
          <ShieldIcon />
          Blind grading is on
        </p>
      </header>

      {justSaved && <Alert tone="success">Grade saved.</Alert>}

      <section className="gd-summary" aria-label="Your progress">
        <div className="gd-ring-wrap">
          <svg className="gd-ring" viewBox="0 0 64 64" aria-hidden="true">
            <circle className="track" cx="32" cy="32" r="27" />
            <circle
              className="fill"
              cx="32"
              cy="32"
              r="27"
              pathLength={100}
              strokeDasharray={`${done * 100} 100`}
            />
          </svg>
          <div>
            <strong>
              {data.graded}
              <small> of {total}</small>
            </strong>
            <span>answers graded</span>
          </div>
        </div>

        <ul className="gd-split" aria-label="Left to grade by topic">
          {TRACKS.map((t) => (
            <li key={t} className={TRACK_CLASS[t]}>
              <span>{TRACK_SHORT[t]}</span>
              <strong>{perTopic[t]}</strong>
            </li>
          ))}
        </ul>

        <div className="gd-next">
          {next ? (
            <>
              <span>{data.remaining} left to grade</span>
              <Link className="gd-next-btn" to={`/grader/${next.answerId}`}>
                Start next answer
              </Link>
            </>
          ) : (
            <span>{total === 0 ? 'Nothing to grade yet' : 'You are all caught up'}</span>
          )}
        </div>
      </section>

      {data.items.length === 0 ? (
        <section className="gd-empty">
          <h2>{total === 0 ? 'Nothing to grade yet' : 'All done'}</h2>
          <p>
            {total === 0
              ? 'Answers show up here once students finish them.'
              : 'You have graded every finished answer. New ones will show up here.'}
          </p>
        </section>
      ) : (
        <section className="gd-panel" aria-labelledby="gd-list-h">
          <div className="gd-tools">
            <h2 id="gd-list-h">To grade</h2>
            <div className="gd-chips" role="group" aria-label="Filter by topic">
              <button type="button" aria-pressed={topic === 'ALL'} onClick={() => setTopic('ALL')}>
                All <small>{data.items.length}</small>
              </button>
              {TRACKS.filter((t) => perTopic[t] > 0).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={TRACK_CLASS[t]}
                  aria-pressed={topic === t}
                  onClick={() => setTopic(t)}
                >
                  {TRACK_SHORT[t]} <small>{perTopic[t]}</small>
                </button>
              ))}
            </div>
            <label className="gd-search">
              <span className="sr-only">Search by participant or question</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                type="search"
                placeholder="Participant or question"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          {shown.length === 0 ? (
            <p className="gd-none">No answers match. Try another topic or clear the search.</p>
          ) : (
            <table className="gd-table">
              <thead>
                <tr>
                  <th scope="col">Participant</th>
                  <th scope="col">Question</th>
                  <th scope="col">Topic</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => {
                  const at = new Date(a.submittedAt);
                  return (
                    <tr key={a.answerId}>
                      <td>
                        <span className="gd-code">{a.participantCode}</span>
                      </td>
                      <td className="gd-q">
                        <Link to={`/grader/${a.answerId}`}>{a.questionTitle}</Link>
                      </td>
                      <td>
                        <span
                          className={`gd-topic ${TRACK_CLASS[a.track]}`}
                          title={TRACK_LABELS[a.track]}
                        >
                          {TRACK_SHORT[a.track]}
                        </span>
                      </td>
                      <td className="gd-when">
                        {dayFmt.format(at)} <small>{timeFmt.format(at)}</small>
                      </td>
                      <td className="gd-act">
                        <Link
                          className="gd-grade"
                          to={`/grader/${a.answerId}`}
                          tabIndex={-1}
                          aria-hidden="true"
                        >
                          Grade
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
