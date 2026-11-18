import { Link } from 'react-router-dom';
import { TRACK_LABELS, type ConsoleOverview } from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { timeAgo, useAdminData } from '../lib/admin.ts';
import { TRACK_CLASS, TRACK_SHORT } from '../lib/tracks.ts';
import { AdminGate, AdminHead, RefreshButton, StatusPill } from '../components/AdminBits.tsx';

const dayFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** Admin home: the whole study at a glance. Read only. */
export function AdminOverviewPage() {
  const { data, error, loadedAt, busy, refresh } = useAdminData(api.consoleOverview);

  return (
    <div className="gd ad">
      <AdminHead
        title="Overview"
        intro="Everything happening in the study at a glance. Participants show by code only."
      >
        <RefreshButton loadedAt={loadedAt} busy={busy} onClick={refresh} />
      </AdminHead>
      <AdminGate error={error} ready={data !== null} onRetry={refresh} />
      {data && <Overview data={data} />}
    </div>
  );
}

function Overview({ data }: { data: ConsoleOverview }) {
  const { participants, rounds, answers, grading } = data;
  const processing =
    answers.byStatus.UPLOADED +
    answers.byStatus.TRANSCRIBING +
    answers.byStatus.TRANSCRIBED +
    answers.byStatus.SCORING;
  const maxDay = Math.max(1, ...data.activity.map((d) => d.answers));
  const weekTotal = data.activity.slice(-7).reduce((s, d) => s + d.answers, 0);

  return (
    <>
      <section className="ad-kpis" aria-label="Key numbers">
        <article className="ad-kpi is-lead">
          <h2>Participants</h2>
          <strong>{participants.total}</strong>
          <p>
            {participants.consented} gave consent · {participants.activeLast7Days} active this week
          </p>
        </article>
        <article className="ad-kpi">
          <h2>Practice rounds</h2>
          <strong>{rounds.total}</strong>
          <p>
            {rounds.completed} finished · {rounds.inProgress} in progress
            {rounds.abandoned > 0 && ` · ${rounds.abandoned} left early`}
          </p>
        </article>
        <article className="ad-kpi">
          <h2>Answers</h2>
          <strong>{answers.total}</strong>
          <p>
            {answers.byStatus.COMPLETE} complete
            {answers.byStatus.FAILED > 0 && (
              <>
                {' · '}
                <b className="ad-bad">{answers.byStatus.FAILED} failed</b>
              </>
            )}
          </p>
        </article>
        <article className="ad-kpi">
          <h2>Fully graded</h2>
          <strong>
            {grading.twoGrades}
            <small> of {grading.completeAnswers}</small>
          </strong>
          <div
            className="ad-stack"
            role="img"
            aria-label={`${grading.twoGrades} with two grades, ${grading.oneGrade} with one, ${grading.noGrades} with none`}
          >
            <span
              className="two"
              style={{ width: `${share(grading.twoGrades, grading.completeAnswers)}%` }}
            />
            <span
              className="one"
              style={{ width: `${share(grading.oneGrade, grading.completeAnswers)}%` }}
            />
          </div>
          <p>
            {grading.oneGrade} with one grade · {grading.noGrades} not started
          </p>
        </article>
      </section>

      <div className="ad-row">
        <section className="gd-card ad-activity" aria-labelledby="ad-act-h">
          <div className="gd-card-head">
            <h2 id="ad-act-h">Answers per day</h2>
            <span>{weekTotal} in the last 7 days</span>
          </div>
          <ol className="ad-bars" aria-label="Answers per day, last 14 days">
            {data.activity.map((d) => {
              const date = new Date(`${d.day}T12:00:00Z`);
              return (
                <li key={d.day} title={`${dayFmt.format(date)}: ${d.answers}`}>
                  <span className="ad-bar-val">{d.answers > 0 ? d.answers : ''}</span>
                  <span className="ad-bar" style={{ height: `${(d.answers / maxDay) * 100}%` }} />
                  <span className="ad-bar-day">{date.getUTCDate()}</span>
                  <span className="sr-only">
                    {dayFmt.format(date)}: {d.answers} answers
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="gd-card" aria-labelledby="ad-pipe-h">
          <div className="gd-card-head">
            <h2 id="ad-pipe-h">Processing</h2>
            <span>{answers.total} answers</span>
          </div>
          <ul className="ad-pipe">
            <li className="is-ok">
              <span>Complete</span>
              <strong>{answers.byStatus.COMPLETE}</strong>
              <i style={{ width: `${share(answers.byStatus.COMPLETE, answers.total)}%` }} />
            </li>
            <li className="is-busy">
              <span>Still processing</span>
              <strong>{processing}</strong>
              <i style={{ width: `${share(processing, answers.total)}%` }} />
            </li>
            <li className="is-bad">
              <span>Failed</span>
              <strong>{answers.byStatus.FAILED}</strong>
              <i style={{ width: `${share(answers.byStatus.FAILED, answers.total)}%` }} />
            </li>
          </ul>
          <p className="gd-sub">
            {data.questions.active} of {data.questions.total} questions are live.{' '}
            <Link to="/admin/questions">See the question bank</Link>
          </p>
        </section>
      </div>

      <div className="ad-row">
        <section className="gd-card" aria-labelledby="ad-graders-h">
          <div className="gd-card-head">
            <h2 id="ad-graders-h">Graders</h2>
            <span>Counts only, never their marks</span>
          </div>
          {grading.graders.length === 0 ? (
            <p className="gd-none">No graders yet. Add one with npm run grader:add.</p>
          ) : (
            <ul className="ad-graders">
              {grading.graders.map((g, i) => (
                <li key={`${g.name}-${i}`}>
                  <span className="ad-avatar" aria-hidden="true">
                    {g.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="ad-grader-main">
                    <div className="ad-grader-top">
                      <strong>{g.name}</strong>
                      {g.role === 'ADMIN' && <span className="ad-pill">Admin</span>}
                      <span className="ad-grader-count">
                        {g.graded} of {grading.completeAnswers}
                      </span>
                    </div>
                    <div className="ad-meter" aria-hidden="true">
                      <span style={{ width: `${share(g.graded, grading.completeAnswers)}%` }} />
                    </div>
                    <span className="ad-grader-sub">
                      {g.remaining} left ·{' '}
                      {g.lastGradedAt ? `last graded ${timeAgo(g.lastGradedAt)}` : 'not started'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="gd-card" aria-labelledby="ad-fail-h">
          <div className="gd-card-head">
            <h2 id="ad-fail-h">Needs attention</h2>
            <span>{answers.byStatus.FAILED} failed</span>
          </div>
          {data.failed.length === 0 ? (
            <p className="ad-allgood">No failed answers. Everything went through.</p>
          ) : (
            <ul className="ad-fails">
              {data.failed.map((f) => (
                <li key={f.answerId}>
                  <div>
                    <strong>{f.questionTitle}</strong>
                    <span>
                      <span className="gd-code">{f.participantCode}</span> · try {f.attempt} ·{' '}
                      {timeAgo(f.updatedAt)}
                    </span>
                  </div>
                  <code>{f.errorCode ?? 'UNKNOWN'}</code>
                </li>
              ))}
            </ul>
          )}
          <p className="gd-sub">
            Students can press Try again on a temporary failure. For the rest, see the pilot
            protocol.
          </p>
        </section>
      </div>

      <section className="gd-panel" aria-labelledby="ad-recent-h">
        <div className="gd-tools">
          <h2 id="ad-recent-h">Latest answers</h2>
          <Link className="ad-more" to="/admin/participants">
            All participants
          </Link>
        </div>
        {data.recent.length === 0 ? (
          <p className="gd-none">No answers yet. They show up here as students practise.</p>
        ) : (
          <div className="ad-scroll">
            <table className="gd-table ad-table">
              <thead>
                <tr>
                  <th scope="col">Participant</th>
                  <th scope="col">Question</th>
                  <th scope="col">Topic</th>
                  <th scope="col">Status</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((a) => (
                  <tr key={a.answerId}>
                    <td data-label="Participant">
                      <span className="gd-code">{a.participantCode}</span>
                    </td>
                    <td data-label="Question" className="gd-q">
                      {a.questionTitle}
                    </td>
                    <td data-label="Topic">
                      <span
                        className={`gd-topic ${TRACK_CLASS[a.track]}`}
                        title={TRACK_LABELS[a.track]}
                      >
                        {TRACK_SHORT[a.track]}
                      </span>
                    </td>
                    <td data-label="Status">
                      <StatusPill status={a.status} />
                    </td>
                    <td data-label="When" className="gd-when">
                      {timeAgo(a.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
