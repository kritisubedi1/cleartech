import { useEffect, useState } from 'react';
import { TRACK_LABELS, type ProgressResponse } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { TrendChart } from '../components/TrendChart.tsx';
import { ResumeProgress } from '../components/ResumeProgress.tsx';
import { loadResumeRuns, type ResumeRun } from '../lib/resumeHistory.ts';
import { Card, ErrorState, LinkButton, Page, Skeleton } from '../components/ui/index.ts';

const date = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function ProgressPage() {
  const [p, setP] = useState<ProgressResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [runs, setRuns] = useState<ResumeRun[]>([]);

  useEffect(() => {
    api.progress().then(setP, (e) => setError(errorMessage(e)));
    // resume results are saved in this browser
    api.profile().then(
      (me) => setRuns(loadResumeRuns(me.participantCode)),
      () => setRuns([]),
    );
  }, []);

  if (error) return <ErrorState title="We couldn't load your progress" message={error} />;
  if (!p) return <Skeleton shape="progress" label="Loading your progress..." />;

  if (p.answers.length === 0)
    return (
      <Page title="My progress" eyebrow="Practice">
        {runs.length > 0 && <ResumeProgress runs={runs} typical={p.typicalPace} />}
        <Card className="empty-progress">
          <h2>Nothing here yet</h2>
          <p>Answer your first question and your scores will show up here over time.</p>
          <LinkButton variant="primary" to="/">
            Start an interview
          </LinkButton>
        </Card>
      </Page>
    );

  const paced = p.answers.filter((a) => a.wordsPerMinute !== null);
  const first = p.answers[0].percent;
  const last = p.answers[p.answers.length - 1].percent;

  return (
    <Page title="My progress" eyebrow="Practice">
      <dl className="progress-stats">
        <div>
          <dt>Answers</dt>
          <dd>{p.answers.length}</dd>
        </div>
        <div>
          <dt>Interviews</dt>
          <dd>{p.sessions}</dd>
        </div>
        <div>
          <dt>Average technical score</dt>
          <dd>{Math.round(p.averagePercent ?? 0)}%</dd>
        </div>
        {p.answers.length > 1 && (
          <div>
            <dt>First to latest</dt>
            <dd>
              {last >= first ? '+' : ''}
              {Math.round(last - first)} pts
            </dd>
          </div>
        )}
      </dl>

      <section className="report-section content-section" aria-labelledby="trend-h">
        <div className="section-head">
          <h2 id="trend-h">Technical score over time</h2>
        </div>
        <p className="muted small">
          Each point is one answer, as a % of that question's marks, so short and long questions
          compare.
        </p>
        <TrendChart
          points={p.answers.map((a) => ({
            label: a.questionTitle,
            note: date(a.answeredAt),
            value: a.percent,
          }))}
          min={0}
          max={100}
          unit="%"
          ariaLabel={`Technical score for your ${p.answers.length} answers, from ${Math.round(first)}% to ${Math.round(last)}%.`}
        />

        <h3>By topic</h3>
        <ul className="topic-bars">
          {p.byTrack.map((t) => (
            <li key={t.track}>
              <span className="topic-name">{TRACK_LABELS[t.track]}</span>
              <span className="topic-bar" aria-hidden="true">
                <span style={{ width: `${t.averagePercent}%` }} />
              </span>
              <span className="topic-value">
                {Math.round(t.averagePercent)}%{' '}
                <span className="muted small">
                  ({t.answers} answer{t.answers === 1 ? '' : 's'})
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {paced.length > 0 && (
        <section className="report-section delivery-section" aria-labelledby="pace-h">
          <div className="section-head">
            <h2 id="pace-h">Speaking pace over time</h2>
          </div>
          <p className="muted small">
            Kept separate on purpose: pace never changes your technical score.
          </p>
          <TrendChart
            points={paced.map((a) => ({
              label: a.questionTitle,
              note: date(a.answeredAt),
              value: a.wordsPerMinute!,
            }))}
            min={0}
            max={250}
            unit=" wpm"
            band={{
              from: p.typicalPace.min,
              to: p.typicalPace.max,
              label: `typical range, ${p.typicalPace.min}–${p.typicalPace.max} words per minute`,
            }}
            ariaLabel={`Your speaking pace for ${paced.length} answers, in words per minute.`}
          />
        </section>
      )}

      {runs.length > 0 && <ResumeProgress runs={runs} typical={p.typicalPace} />}

      <Card>
        <h2>All your answers</h2>
        <table className="progress-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Question</th>
              <th scope="col">Topic</th>
              <th scope="col">Technical</th>
              <th scope="col">Pace</th>
              <th scope="col">
                <span className="sr-only">Report</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...p.answers].reverse().map((a) => (
              <tr key={a.answerId}>
                <td data-label="Date">{date(a.answeredAt)}</td>
                <td data-label="Question">{a.questionTitle}</td>
                <td data-label="Topic">{TRACK_LABELS[a.track]}</td>
                <td data-label="Technical">
                  {a.score} / {a.maxScore}
                </td>
                <td data-label="Pace">
                  {a.wordsPerMinute === null ? '–' : `${a.wordsPerMinute} wpm`}
                </td>
                <td>
                  <LinkButton
                    size="sm"
                    to={`/report/${a.answerId}`}
                    aria-label={`View report, ${a.questionTitle}`}
                  >
                    View report
                  </LinkButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
