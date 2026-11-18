import { useEffect, useState } from 'react';
import { TRACK_LABELS, TRACKS, type ResultsSummary } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { TRACK_CLASS, TRACK_SHORT } from '../lib/tracks.ts';
import { Button, ErrorState, Loading, usePageTitle } from '../components/ui/index.ts';

const pct = (x: number | null) => (x === null ? 'n/a' : `${Math.round(x * 100)}%`);
const pts = (x: number | null) => (x === null ? 'n/a' : `${x} pts`);

// chart area inside a 0 to 100 grid, with room for axis labels
const W = 420;
const H = 320;
const PAD = { l: 44, r: 16, t: 16, b: 40 };
const sx = (v: number) => PAD.l + (v / 100) * (W - PAD.l - PAD.r);
const sy = (v: number) => H - PAD.b - (v / 100) * (H - PAD.t - PAD.b);

/** Admin only: how closely the AI's marks match the two human graders. */
export function ResultsPage() {
  usePageTitle('Results');
  const [data, setData] = useState<ResultsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.results().then(setData, (e) => setError(errorMessage(e)));
  }, []);

  if (error)
    return (
      <ErrorState
        title="We couldn't load the results"
        message={error}
        action={
          <Button variant="primary" onClick={() => window.location.reload()}>
            Try again
          </Button>
        }
      />
    );
  if (!data) return <Loading text="Loading results..." />;

  const { counts } = data;
  const waiting = counts.aiGraded - counts.fullyGraded;
  const maxTrackDiff = Math.max(10, ...data.byTrack.map((t) => t.meanAbsDiffPct ?? 0));

  return (
    <div className="gd results-page">
      <header className="gd-head">
        <div>
          <h1>Results</h1>
          <p>
            How closely the AI's marks match the two human graders. An answer shows up here only
            after both graders have marked it, so nobody sees an AI score before grading blind.
          </p>
        </div>
        <p className="gd-blind">Admin only</p>
      </header>

      {counts.fullyGraded === 0 ? (
        <section className="gd-summary rs-wait" aria-label="Grading progress">
          <div className="gd-ring-wrap">
            <div>
              <strong>
                {counts.fullyGraded}
                <small> of {counts.completeAnswers}</small>
              </strong>
              <span>answers marked by both graders</span>
            </div>
          </div>
          <ul className="gd-split" aria-label="Where the answers are">
            <li>
              <span>Finished by students</span>
              <strong>{counts.completeAnswers}</strong>
            </li>
            <li>
              <span>One grade so far</span>
              <strong>{counts.oneHumanGrade}</strong>
            </li>
            <li>
              <span>Both grades</span>
              <strong>{counts.fullyGraded}</strong>
            </li>
          </ul>
          <p className="rs-wait-note">
            The comparison shows up here after both graders have marked at least one answer.
          </p>
        </section>
      ) : (
        <section className="results-stats" aria-label="Summary">
          <div className="results-stat">
            <span>Fully graded</span>
            <strong>
              {counts.fullyGraded}
              <small> of {counts.completeAnswers}</small>
            </strong>
            <em>
              {waiting > 0 ? `${waiting} still waiting for a grader` : 'Every answer is graded'}
            </em>
          </div>
          <div className="results-stat">
            <span>AI vs graders</span>
            <strong>
              {data.meanAbsDiffPct ?? 'n/a'}
              <small> pts off</small>
            </strong>
            <em>Average gap, out of 100</em>
          </div>
          <div className="results-stat">
            <span>Same mark as a grader</span>
            <strong>{pct(data.aiHumanExact)}</strong>
            <em>Criteria where the AI matched exactly</em>
          </div>
          <div className="results-stat is-quiet">
            <span>Graders agree</span>
            <strong>{pct(data.humanHumanExact)}</strong>
            <em>The two people, for comparison</em>
          </div>
        </section>
      )}

      {counts.fullyGraded === 0 ? null : (
        <div className="results-grid">
          <section className="results-card" aria-labelledby="scatter-h">
            <h2 id="scatter-h">AI score against the graders' average</h2>
            <p className="results-note">
              Each dot is one answer, as a percentage of its maximum. Dots on the diagonal mean the
              AI and the graders agreed.{' '}
              {data.meanBiasPct !== null &&
                (data.meanBiasPct > 0
                  ? `On average the AI gave ${data.meanBiasPct} points more.`
                  : data.meanBiasPct < 0
                    ? `On average the AI gave ${Math.abs(data.meanBiasPct)} points less.`
                    : 'On average there was no lean either way.')}
            </p>
            <svg
              className="results-scatter"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Scatter chart of AI score against human average score"
            >
              {[0, 25, 50, 75, 100].map((v) => (
                <g key={v}>
                  <line className="grid" x1={sx(0)} x2={sx(100)} y1={sy(v)} y2={sy(v)} />
                  <line className="grid" x1={sx(v)} x2={sx(v)} y1={sy(0)} y2={sy(100)} />
                  <text className="tick" x={PAD.l - 8} y={sy(v) + 4} textAnchor="end">
                    {v}
                  </text>
                  <text className="tick" x={sx(v)} y={H - PAD.b + 18} textAnchor="middle">
                    {v}
                  </text>
                </g>
              ))}
              <line className="diag" x1={sx(0)} y1={sy(0)} x2={sx(100)} y2={sy(100)} />
              <text className="axis" x={(sx(0) + sx(100)) / 2} y={H - 4} textAnchor="middle">
                Graders' average (%)
              </text>
              <text
                className="axis"
                transform={`translate(12 ${(sy(0) + sy(100)) / 2}) rotate(-90)`}
                textAnchor="middle"
              >
                AI (%)
              </text>
              {data.points.map((p) => (
                <circle
                  key={p.answerId}
                  className={`dot ${TRACK_CLASS[p.track]}`}
                  cx={sx(p.humanPct)}
                  cy={sy(p.aiPct)}
                  r={6}
                >
                  <title>
                    {`${p.participantCode}, ${p.questionSlug}: AI ${p.aiTotal}/${p.maxScore}, graders ${p.humanTotals.join(' and ')}`}
                  </title>
                </circle>
              ))}
            </svg>
            <ul className="results-legend">
              {TRACKS.map((t) => (
                <li key={t} className={TRACK_CLASS[t]}>
                  {TRACK_LABELS[t]}
                </li>
              ))}
            </ul>
          </section>

          <section className="results-card" aria-labelledby="track-h">
            <h2 id="track-h">Average gap by topic</h2>
            <p className="results-note">
              Smaller is better. The number after each topic is how many answers it covers.
            </p>
            <ul className="results-bars">
              {data.byTrack.map((t) => (
                <li key={t.track} className={TRACK_CLASS[t.track]}>
                  <span className="name">
                    {TRACK_LABELS[t.track]} <small>({t.n})</small>
                  </span>
                  <span className="bar" aria-hidden="true">
                    <span style={{ width: `${((t.meanAbsDiffPct ?? 0) / maxTrackDiff) * 100}%` }} />
                  </span>
                  <span className="val">{pts(t.meanAbsDiffPct)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="results-card results-wide" aria-labelledby="table-h">
            <h2 id="table-h">Every graded answer</h2>
            <div className="results-table-wrap">
              <table className="results-table">
                <thead>
                  <tr>
                    <th scope="col">Participant</th>
                    <th scope="col">Question</th>
                    <th scope="col">AI</th>
                    <th scope="col">Grader 1</th>
                    <th scope="col">Grader 2</th>
                    <th scope="col">Gap</th>
                  </tr>
                </thead>
                <tbody>
                  {data.points.map((p) => (
                    <tr key={p.answerId}>
                      <td data-label="Participant">
                        <span className="gd-code">{p.participantCode}</span>
                      </td>
                      <td data-label="Question">
                        <span className="rs-q">
                          <span className={`gd-topic ${TRACK_CLASS[p.track]}`}>
                            {TRACK_SHORT[p.track]}
                          </span>
                          {p.questionSlug}
                        </span>
                      </td>
                      <td data-label="AI">
                        {p.aiTotal}/{p.maxScore}
                      </td>
                      <td data-label="Grader 1">
                        {p.humanTotals[0]}/{p.maxScore}
                      </td>
                      <td data-label="Grader 2">
                        {p.humanTotals[1]}/{p.maxScore}
                      </td>
                      <td data-label="Gap">
                        {Math.round(Math.abs(p.aiPct - p.humanPct) * 10) / 10}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <p className="results-foot">
        This is a quick live view. The numbers for the final report come from{' '}
        <code>analysis/agreement.py</code> on the research export.
      </p>
    </div>
  );
}
