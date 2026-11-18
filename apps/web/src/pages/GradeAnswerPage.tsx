import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { TRACK_LABELS, type GraderAnswer } from '@cleartech/shared';
import { ApiRequestError, api, errorMessage } from '../lib/api.ts';
import { TRACK_CLASS } from '../lib/tracks.ts';
import { ShieldIcon } from '../components/icons.tsx';
import {
  Alert,
  Button,
  ErrorState,
  LinkButton,
  Loading,
  Page,
  usePageTitle,
} from '../components/ui/index.ts';

type Message = { tone: 'error' | 'success'; text: string } | null;

// 0, 0.5, 1 ... up to the criterion's points
const steps = (max: number) => Array.from({ length: max * 2 + 1 }, (_, i) => i / 2);
const half = (v: number) => (v % 1 === 0 ? String(v) : `${Math.floor(v) || ''}½`);

/** Grade one answer (CT-19). Blind: nothing on this page comes from the AI or another evaluator. */
export function GradeAnswerPage() {
  const { answerId = '' } = useParams();
  const navigate = useNavigate();
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved === true;
  const [answer, setAnswer] = useState<GraderAnswer | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<{ graded: boolean; text: string } | null>(null);
  usePageTitle(answer ? `Grade ${answer.participantCode}` : 'Grade answer');

  useEffect(() => {
    api.graderAnswer(answerId).then(setAnswer, (e) =>
      setLoadError({
        graded: e instanceof ApiRequestError && e.code === 'ALREADY_GRADED',
        text: errorMessage(e),
      }),
    );
    // only used for the "N left" note, so a failure here is fine to ignore
    api.graderQueue().then(
      (q) => setLeft(q.remaining),
      () => setLeft(null),
    );
  }, [answerId]);

  if (loadError)
    return (
      <Page
        title="Grade answer"
        back={
          <Link to="/grader" className="back-link">
            Back to the queue
          </Link>
        }
      >
        <ErrorState
          title={loadError.graded ? 'Already graded' : 'Could not open this answer'}
          message={
            loadError.graded
              ? 'You have already graded this answer. Grades are final so the two graders stay independent.'
              : loadError.text
          }
          action={<LinkButton to="/grader">Back to the queue</LinkButton>}
        />
      </Page>
    );
  // after "save and go to next" the old answer is still in state until the new one loads
  if (!answer || answer.answerId !== answerId) return <Loading text="Opening the answer..." />;

  const words = answer.transcript.trim() ? answer.transcript.trim().split(/\s+/).length : 0;

  return (
    <div className="gd gd-work">
      <nav className="gd-crumbs" aria-label="Breadcrumb">
        <Link to="/grader">Grading queue</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{answer.participantCode}</span>
        {left !== null && <em>{left} left to grade</em>}
      </nav>

      <header className="gd-work-head">
        <h1>{answer.question.title}</h1>
        <ul className="gd-tags">
          <li className="gd-code">{answer.participantCode}</li>
          <li className={`gd-topic ${TRACK_CLASS[answer.question.track]}`}>
            {TRACK_LABELS[answer.question.track]}
          </li>
          <li>Rubric v{answer.rubric.version}</li>
          <li className="gd-tag-blind">
            <ShieldIcon /> Blind
          </li>
        </ul>
      </header>

      {justSaved && <Alert tone="success">Grade saved. Here is the next answer.</Alert>}

      <div className="gd-split-view">
        <div className="gd-read">
          <section className="gd-card" aria-labelledby="g-question">
            <h2 id="g-question">Question</h2>
            <p className="gd-prompt">{answer.question.prompt}</p>
          </section>

          <section className="gd-card gd-said" aria-labelledby="g-said">
            <div className="gd-card-head">
              <h2 id="g-said">What the student said</h2>
              <span>{words} words</span>
            </div>
            {words > 0 ? (
              <blockquote className="gd-transcript">{answer.transcript}</blockquote>
            ) : (
              <p className="gd-none">The transcript is empty. The student may not have spoken.</p>
            )}
          </section>

          <details className="gd-card gd-ref">
            <summary>
              <h2>Reference answer</h2>
              <span>Show</span>
            </summary>
            <p>{answer.rubric.referenceAnswer}</p>
          </details>

          <TermCheckForm key={`terms-${answer.answerId}`} answer={answer} />
        </div>

        {/* keyed by answer so each new answer starts with a clean form */}
        <ScoreForm
          key={`score-${answer.answerId}`}
          answer={answer}
          onSaved={async () => {
            // straight to the next answer, so grading 10 in a row is quick
            const next = (await api.graderQueue().catch(() => null))?.items[0];
            navigate(next ? `/grader/${next.answerId}` : '/grader', {
              state: { saved: true },
            });
          }}
        />
      </div>
    </div>
  );
}

function ScoreForm({ answer, onSaved }: { answer: GraderAnswer; onSaved: () => Promise<void> }) {
  const criteria = answer.rubric.criteria;
  const [points, setPoints] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [openComment, setOpenComment] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [msg, setMsg] = useState<Message>(null);

  const scored = criteria.filter((c) => points[c.key] !== undefined).length;
  const missing = criteria.length - scored;
  const total = criteria.reduce((sum, c) => sum + (points[c.key] ?? 0), 0);
  const dirty = scored > 0 || notes.trim() !== '';

  // warn before closing the tab with a half-done grade
  useEffect(() => {
    if (!dirty || busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (missing) {
      setMsg({
        tone: 'error',
        text: `Score every criterion before saving (0 is fine). ${missing} still ${missing === 1 ? 'needs' : 'need'} a score.`,
      });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await api.submitGrade(answer.answerId, {
        notes: notes.trim() || undefined,
        scores: criteria.map((c) => ({
          criterionKey: c.key,
          pointsAwarded: points[c.key],
          comment: comments[c.key]?.trim() || undefined,
        })),
      });
      await onSaved();
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
      setBusy(false);
    }
  }

  return (
    <form className="gd-score" onSubmit={submit} noValidate aria-labelledby="g-score">
      <div className="gd-score-head">
        <div>
          <h2 id="g-score">Your score</h2>
          <span>
            {scored} of {criteria.length} criteria scored
          </span>
        </div>
        <strong aria-live="polite">
          {total}
          <small> / {answer.rubric.maxScore}</small>
        </strong>
      </div>
      <div className="gd-score-bar" aria-hidden="true">
        <span style={{ width: `${(scored / Math.max(1, criteria.length)) * 100}%` }} />
      </div>

      <div className="gd-score-body">
        <ol className="gd-crits">
          {criteria.map((c, i) => {
            const value = points[c.key];
            const isMissing = tried && value === undefined;
            return (
              <li key={c.key} className={isMissing ? 'is-missing' : undefined}>
                <fieldset>
                  <legend>
                    <span className="gd-crit-n">{i + 1}</span>
                    <span className="gd-crit-text">{c.description}</span>
                    <span className="gd-crit-max">
                      {c.points} {c.points === 1 ? 'pt' : 'pts'}
                    </span>
                  </legend>

                  <div
                    className="gd-seg"
                    style={{ '--n': c.points * 2 + 1 } as React.CSSProperties}
                  >
                    {steps(c.points).map((v) => (
                      <label key={v} className={value === v ? 'is-on' : undefined}>
                        <input
                          type="radio"
                          name={`crit-${c.key}`}
                          value={v}
                          checked={value === v}
                          aria-label={`${v} of ${c.points} points`}
                          onChange={() => setPoints({ ...points, [c.key]: v })}
                        />
                        <span aria-hidden="true">{half(v)}</span>
                      </label>
                    ))}
                  </div>
                  {isMissing && <p className="gd-crit-err">Pick a score for this one.</p>}

                  <div className="gd-guide">
                    <p className="ok">
                      <b>Accept</b> {c.acceptablePhrasings.join('; ')}
                    </p>
                    {c.commonMisconceptions.length > 0 && (
                      <p className="no">
                        <b>Don't accept</b> {c.commonMisconceptions.join('; ')}
                      </p>
                    )}
                  </div>

                  {openComment[c.key] || comments[c.key] ? (
                    <input
                      className="gd-comment"
                      aria-label={`Comment on: ${c.description}`}
                      placeholder="Why this score? (optional)"
                      maxLength={1000}
                      autoFocus={openComment[c.key] && !comments[c.key]}
                      value={comments[c.key] ?? ''}
                      onChange={(e) => setComments({ ...comments, [c.key]: e.target.value })}
                    />
                  ) : (
                    <button
                      type="button"
                      className="gd-add-comment"
                      onClick={() => setOpenComment({ ...openComment, [c.key]: true })}
                    >
                      Add a comment
                    </button>
                  )}
                </fieldset>
              </li>
            );
          })}
        </ol>

        <label className="gd-notes">
          <span>Notes on the whole answer (optional)</span>
          <textarea
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      </div>

      <div className="gd-save">
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Button type="submit" variant="primary" busy={busy} busyText="Saving...">
          Save and open next
        </Button>
        <p>Grades are final once saved.</p>
      </div>
    </form>
  );
}

function TermCheckForm({ answer }: { answer: GraderAnswer }) {
  const terms = answer.question.keyTerms;
  // start from what was saved before (the check is shared by both evaluators)
  const saved = answer.termAudit?.missedTerms ?? [];
  const [missed, setMissed] = useState<Set<string>>(
    () => new Set(saved.filter((t) => terms.includes(t))),
  );
  const [other, setOther] = useState(() => saved.filter((t) => !terms.includes(t)).join(', '));
  const [notes, setNotes] = useState(answer.termAudit?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message>(null);

  function toggle(term: string) {
    const next = new Set(missed);
    if (next.has(term)) next.delete(term);
    else next.add(term);
    setMissed(next);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const extra = other
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      await api.saveTermAudit(answer.answerId, {
        missedTerms: [...missed, ...extra],
        notes: notes.trim() || undefined,
      });
      setMsg({ tone: 'success', text: 'Transcript check saved.' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="gd-card" aria-labelledby="g-terms">
      <form className="gd-terms" onSubmit={save}>
        <div>
          <h2 id="g-terms">Transcript check</h2>
          <p className="gd-sub">
            Tick any technical word the student said that the transcript got wrong. This checks the
            speech-to-text, not the student, and doesn't change the score.
          </p>
        </div>
        {terms.length > 0 && (
          <fieldset className="gd-term-chips">
            <legend className="sr-only">Technical words the transcript got wrong</legend>
            {terms.map((t) => (
              <label key={t} className={missed.has(t) ? 'is-on' : undefined}>
                <input type="checkbox" checked={missed.has(t)} onChange={() => toggle(t)} />
                <span>{t}</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="gd-term-fields">
          <label>
            <span>Other words it got wrong</span>
            <input
              value={other}
              placeholder="Separate with commas"
              onChange={(e) => setOther(e.target.value)}
            />
          </label>
          <label>
            <span>Notes (optional)</span>
            <input maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <div>
          <Button type="submit" size="sm" busy={busy} busyText="Saving...">
            Save transcript check
          </Button>
        </div>
      </form>
    </section>
  );
}
