import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { TRACK_LABELS, type AnswerReport, type SessionDetailResponse } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { latestAnswerPerQuestion } from '../lib/answer-progress.ts';
import {
  Badge,
  EmptyState,
  ErrorState,
  LinkButton,
  Loading,
  Page,
} from '../components/ui/index.ts';

interface Summary {
  detail: SessionDetailResponse;
  reports: AnswerReport[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// CT-18: every answered question in one place. Technical and delivery stay in separate sections.
export function SessionSummaryPage() {
  const { sessionId = '' } = useParams();
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const detail = await api.session(sessionId);
      const complete = [...latestAnswerPerQuestion(detail.answers).values()].filter(
        (a) => a.status === 'COMPLETE',
      );
      const reports = await Promise.all(complete.map((a) => api.report(a.answerId)));
      setData({ detail, reports });
    })().catch((e) => setError(errorMessage(e)));
  }, [sessionId]);

  if (error)
    return (
      <ErrorState
        title="We couldn't load this summary"
        message={error}
        action={<LinkButton to="/">Go to the home page</LinkButton>}
      />
    );
  if (!data) return <Loading text="Loading your summary..." />;

  const { detail, reports } = data;
  const backToSession = sessionStorage.getItem(`session:${sessionId}`) ? (
    <LinkButton to={`/session/${sessionId}`}>Back to the questions</LinkButton>
  ) : null;

  if (reports.length === 0)
    return (
      <Page title="Session summary" eyebrow={TRACK_LABELS[detail.track]}>
        <EmptyState
          title="No results yet"
          message="Answer at least one question and wait for it to finish, then come back here."
          action={backToSession ?? <LinkButton to="/">Go to the home page</LinkButton>}
        />
      </Page>
    );

  const score = reports.reduce((s, r) => s + r.content.score, 0);
  const max = reports.reduce((s, r) => s + r.content.maxScore, 0);
  const avgPace = Math.round(
    reports.reduce((s, r) => s + r.delivery.wordsPerMinute, 0) / reports.length,
  );
  const fillers = reports.reduce((s, r) => s + r.delivery.fillerCount, 0);

  return (
    <Page
      title="Session summary"
      eyebrow={TRACK_LABELS[detail.track]}
      intro={`${reports.length} answered question${reports.length === 1 ? '' : 's'}. Technical scores and delivery are kept separate: how you spoke never changes your score.`}
    >
      <section className="report-section content-section" aria-labelledby="sum-content-h">
        <div className="section-head">
          <h2 id="sum-content-h">Technical correctness</h2>
          <p className="score" aria-label={`Total ${round1(score)} out of ${max}`}>
            {round1(score)} <span>/ {max}</span>
          </p>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Technical scores table">
          <table className="summary-table">
            <caption className="sr-only">Technical score for each question</caption>
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Score</th>
                <th scope="col" className="cell-action">
                  <span className="sr-only">Report</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.answerId}>
                  <th scope="row">{r.question.title}</th>
                  <td>
                    {r.content.score} / {r.content.maxScore}
                  </td>
                  <td className="cell-action">
                    <LinkButton size="sm" to={`/report/${r.answerId}`}>
                      View report<span className="sr-only"> for {r.question.title}</span>
                    </LinkButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="report-section delivery-section" aria-labelledby="sum-delivery-h">
        <div className="section-head">
          <h2 id="sum-delivery-h">Delivery observations</h2>
          <Badge>Not scored</Badge>
        </div>
        <p className="muted small">
          Average pace {avgPace} words per minute, {fillers} filler word{fillers === 1 ? '' : 's'}{' '}
          in total. These are notes on how you spoke and are not part of any score.
        </p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Delivery notes table">
          <table className="summary-table">
            <caption className="sr-only">Delivery notes for each question, not scored</caption>
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Pace</th>
                <th scope="col">Filler words</th>
                <th scope="col">Long pauses</th>
                <th scope="col">Speaking time</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.answerId}>
                  <th scope="row">{r.question.title}</th>
                  <td>{r.delivery.wordsPerMinute} wpm</td>
                  <td>{r.delivery.fillerCount}</td>
                  <td>{r.delivery.longPauseCount}</td>
                  <td>{r.delivery.speakingTimeSec}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="row">
        {backToSession}
        <LinkButton to="/">Practice another topic</LinkButton>
      </div>
    </Page>
  );
}
