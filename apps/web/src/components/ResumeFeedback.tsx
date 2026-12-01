import type { ResumeFeedbackResponse } from '@cleartech/shared';
import { PaceGauge } from './PaceGauge.tsx';
import { Alert, Badge, Card, Loading } from './ui/index.ts';

/** Feedback at the end of a resume interview. No score, and not saved. */
export function ResumeFeedback({
  feedback,
}: {
  feedback: ResumeFeedbackResponse | 'loading' | 'failed' | null;
}) {
  if (feedback === null)
    return (
      <Card className="resume-feedback">
        <p className="muted">
          You skipped every question, so there is nothing to give feedback on. Start again when
          you're ready.
        </p>
      </Card>
    );
  if (feedback === 'loading') return <Loading text="Writing your feedback..." />;
  if (feedback === 'failed')
    return (
      <Alert tone="warning">
        We couldn't get your feedback right now. Your answers weren't saved, so try the interview
        again later.
      </Alert>
    );

  const d = feedback.delivery;
  return (
    <div className="resume-feedback">
      <section className="report-section delivery-section" aria-labelledby="rf-delivery">
        <div className="section-head">
          <h2 id="rf-delivery">How you spoke</h2>
          <Badge>Not scored</Badge>
        </div>
        {d.pace !== 'none' && <PaceGauge wpm={d.wordsPerMinute} min={d.slowWpm} max={d.fastWpm} />}
        <dl className="metrics">
          <div>
            <dt>Filler words</dt>
            <dd>{d.fillerCount}</dd>
          </div>
          <div>
            <dt>Long pauses</dt>
            <dd>{d.longPauseCount}</dd>
          </div>
          <div>
            <dt>Unsure phrases</dt>
            <dd>{d.hedgeCount}</dd>
          </div>
        </dl>
        <ul className="observations">
          {d.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="muted small">
          Counted from your recording with simple rules, like the delivery notes in a topic report.
          "Unsure phrases" are words like "I think" or "maybe". They can't measure how confident you
          feel, only how you might sound.
        </p>
      </section>

      {feedback.items ? (
        <section className="report-section" aria-labelledby="rf-answers">
          <div className="section-head">
            <h2 id="rf-answers">Your answers</h2>
            <Badge>Practice feedback</Badge>
          </div>
          <ol className="resume-feedback-list">
            {feedback.items.map((item, n) => (
              <li key={n}>
                <h3>{item.question}</h3>
                <dl>
                  <dt>What worked</dt>
                  <dd>{item.strength}</dd>
                  <dt>Next time</dt>
                  <dd>{item.improve}</dd>
                </dl>
              </li>
            ))}
          </ol>
          {feedback.overall && (
            <div className="resume-feedback-overall">
              <h3>One habit to work on</h3>
              <p>{feedback.overall}</p>
            </div>
          )}
        </section>
      ) : (
        <Alert tone="info">
          Written feedback on your answers isn't available right now. The notes on how you spoke are
          above.
        </Alert>
      )}
    </div>
  );
}
