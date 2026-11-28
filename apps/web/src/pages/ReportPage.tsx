import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { AnswerReport } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  LinkButton,
  Page,
  Skeleton,
} from '../components/ui/index.ts';
import { ScoreMark } from '../components/ScoreMark.tsx';
import { MarginMark } from '../components/MarginMark.tsx';
import { splitByEvidence } from '../lib/evidence.ts';
import { ContentGlance } from '../components/ContentGlance.tsx';
import { PaceGauge } from '../components/PaceGauge.tsx';

/**
 * The two sections look different on purpose (proposal section 3), so nobody reads the
 * delivery notes as part of the technical score.
 */
export function ReportPage() {
  const { answerId = '' } = useParams();
  const nav = useNavigate();
  const [r, setR] = useState<AnswerReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [lit, setLit] = useState<string | null>(null);
  const parts = useMemo(
    () =>
      r
        ? splitByEvidence(
            r.transcript,
            r.content.criteria.map((c) => ({ key: c.key, quote: c.evidenceQuote })),
          )
        : [],
    [r],
  );
  const quoted = new Set(parts.filter((p) => p.key).map((p) => p.key));

  function jumpTo(key: string) {
    const el = document.getElementById(`crit-${key}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus({ preventScroll: true });
  }

  function showInTranscript(key: string) {
    setLit(key);
    const el = document.getElementById(`said-${key}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus({ preventScroll: true });
  }

  useEffect(() => {
    api
      .report(answerId)
      .then(setR)
      .catch((e) => setError(errorMessage(e)));
  }, [answerId]);

  if (error)
    return (
      <ErrorState
        title="We couldn't load this report"
        message={error}
        action={<LinkButton to="/">Go to home page</LinkButton>}
      />
    );
  if (!r) return <Skeleton shape="report" label="Loading report..." />;

  return (
    <Page
      title={r.question.title}
      eyebrow="Report"
      back={
        <button type="button" className="back-link" onClick={() => nav(-1)}>
          Back to your interview
        </button>
      }
    >
      <section className="report-section content-section" aria-labelledby="content-h">
        <div className="section-head">
          <h2 id="content-h">Technical correctness</h2>
          <ScoreMark score={r.content.score} max={r.content.maxScore} />
        </div>
        <p className="muted small">
          Graded only against this question's rubric (v{r.content.rubricVersion}). Pace, pauses and
          filler words are not part of this score.
        </p>
        <ContentGlance criteria={r.content.criteria} onJump={jumpTo} />
        <ul className="criteria marked">
          {r.content.criteria.map((c) => {
            // colour alone isn't enough for colour-blind readers, so say it in words too
            const result =
              c.pointsAwarded === c.pointsPossible
                ? { cls: 'full', label: 'Full marks' }
                : c.pointsAwarded > 0
                  ? { cls: 'partial', label: 'Partly met' }
                  : { cls: 'none', label: 'Not met' };
            return (
              <li key={c.key} id={`crit-${c.key}`} tabIndex={-1} className={result.cls}>
                <MarginMark result={result.cls as 'full' | 'partial' | 'none'} />
                <div className="crit-head">
                  <strong>{c.description}</strong>
                  <span>
                    <span className="crit-result">{result.label}</span>
                    {c.pointsAwarded} / {c.pointsPossible}
                    <span className="sr-only"> points</span>
                  </span>
                </div>
                <p>{c.justification}</p>
                {c.evidenceQuote && (
                  <blockquote>
                    <span className="sr-only">You said: </span>"{c.evidenceQuote}"
                  </blockquote>
                )}
                {quoted.has(c.key) && (
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => showInTranscript(c.key)}
                  >
                    Show where you said it
                  </button>
                )}
                {c.pointsAwarded < c.pointsPossible && c.example && (
                  <div className="crit-tip">
                    <strong>
                      To get{' '}
                      {result.cls !== 'none'
                        ? 'full marks'
                        : c.pointsPossible > 1
                          ? 'these points'
                          : 'this point'}
                    </strong>
                    <p>You could say something like: "{c.example}"</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <details className="model-answer">
        <summary>See a model answer</summary>
        <p>{r.content.referenceAnswer}</p>
        <p className="muted small">
          One good way to answer, written by the team. Yours can use different words and still get
          full marks.
        </p>
      </details>

      <section className="report-section delivery-section" aria-labelledby="delivery-h">
        <div className="section-head">
          <h2 id="delivery-h">Delivery observations</h2>
          <Badge>Not scored</Badge>
        </div>
        <PaceGauge
          wpm={r.delivery.wordsPerMinute}
          min={r.delivery.typicalPace.min}
          max={r.delivery.typicalPace.max}
        />
        <dl className="metrics">
          <div>
            <dt>Filler words</dt>
            <dd>{r.delivery.fillerCount}</dd>
          </div>
          <div>
            <dt>Pauses</dt>
            <dd>{r.delivery.pauseCount}</dd>
          </div>
          <div>
            <dt>Long pauses</dt>
            <dd>{r.delivery.longPauseCount}</dd>
          </div>
          <div>
            <dt>Speaking time</dt>
            <dd>{r.delivery.speakingTimeSec}s</dd>
          </div>
        </dl>
        <ul className="observations">
          {r.delivery.observations.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </section>

      <Card>
        <section className="said" aria-labelledby="said-h">
          <h2 id="said-h">What you said</h2>
          {quoted.size > 0 && (
            <p className="muted small">
              Highlighted parts are the words the grader quoted as evidence.
            </p>
          )}
          <p className="transcript">
            {parts.map((p, i) =>
              p.key ? (
                <mark
                  key={i}
                  id={`said-${p.key}`}
                  tabIndex={-1}
                  className={lit === p.key ? 'is-lit' : undefined}
                  onAnimationEnd={() => setLit(null)}
                >
                  {p.text}
                </mark>
              ) : (
                <span key={i}>{p.text}</span>
              ),
            )}
          </p>
        </section>
      </Card>

      <div className="report-actions no-print">
        <Button
          onClick={() => {
            // the model answer is folded away on screen, but belongs in the saved copy
            document
              .querySelectorAll('details.model-answer')
              .forEach((d) => d.setAttribute('open', ''));
            window.print();
          }}
        >
          Save as PDF
        </Button>
        <span className="muted small">Opens the print window. Choose "Save as PDF".</span>
      </div>
    </Page>
  );
}
