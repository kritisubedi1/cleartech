import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { TRACK_LABELS, type GraderAnswer } from '@cleartech/shared';
import { ApiRequestError, api, errorMessage } from '../lib/api.ts';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  ErrorState,
  Input,
  LinkButton,
  Loading,
  Page,
  Textarea,
} from '../components/ui/index.ts';

type Message = { tone: 'error' | 'success'; text: string } | null;

const backLink = (
  <Link to="/grader" className="back-link">
    Back to the list
  </Link>
);

/** Grade one answer (CT-19). Blind: nothing on this page comes from the AI or another evaluator. */
export function GradeAnswerPage() {
  const { answerId = '' } = useParams();
  const navigate = useNavigate();
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved === true;
  const [answer, setAnswer] = useState<GraderAnswer | null>(null);
  const [loadError, setLoadError] = useState<{ graded: boolean; text: string } | null>(null);

  useEffect(() => {
    api.graderAnswer(answerId).then(setAnswer, (e) =>
      setLoadError({
        graded: e instanceof ApiRequestError && e.code === 'ALREADY_GRADED',
        text: errorMessage(e),
      }),
    );
  }, [answerId]);

  if (loadError)
    return (
      <Page title="Grade answer" back={backLink}>
        <ErrorState
          title={loadError.graded ? 'Already graded' : 'Could not open this answer'}
          message={
            loadError.graded
              ? 'You have already graded this answer. Grades are final so the two evaluators stay independent.'
              : loadError.text
          }
          action={<LinkButton to="/grader">Back to the list</LinkButton>}
        />
      </Page>
    );
  // after "save and go to next" the old answer is still in state until the new one loads
  if (!answer || answer.answerId !== answerId) return <Loading />;

  return (
    <Page title={answer.question.title} eyebrow="Blind grading" back={backLink}>
      {justSaved && <Alert tone="success">Grade saved. Here is the next answer.</Alert>}
      <div className="question-meta">
        <Badge>{answer.participantCode}</Badge>
        <Badge>{TRACK_LABELS[answer.question.track]}</Badge>
        <Badge>Rubric v{answer.rubric.version}</Badge>
      </div>

      <Card as="section" aria-labelledby="g-question">
        <h2 id="g-question">Question</h2>
        <p className="prompt">{answer.question.prompt}</p>
        <h3>What the student said</h3>
        <p className="transcript">{answer.transcript || '(empty transcript)'}</p>
        <details>
          <summary>Reference answer</summary>
          <p>{answer.rubric.referenceAnswer}</p>
        </details>
      </Card>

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

      <TermCheckForm key={`terms-${answer.answerId}`} answer={answer} />
    </Page>
  );
}

function ScoreForm({ answer, onSaved }: { answer: GraderAnswer; onSaved: () => Promise<void> }) {
  const criteria = answer.rubric.criteria;
  const [points, setPoints] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message>(null);

  const fieldError = (key: string, max: number): string | null => {
    const raw = points[key];
    if (raw === undefined || raw === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > max) return `Between 0 and ${max}`;
    if (n * 2 !== Math.round(n * 2)) return 'Use steps of 0.5';
    return null;
  };
  const missing = criteria.filter((c) => (points[c.key] ?? '') === '');
  const invalid = criteria.some((c) => fieldError(c.key, c.points));
  // only count valid numbers, so the total never shows something that can't be saved
  const total = criteria.reduce(
    (sum, c) => sum + (fieldError(c.key, c.points) ? 0 : Number(points[c.key]) || 0),
    0,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length || invalid) {
      setMsg({ tone: 'error', text: 'Give every criterion a score (0 is fine) before saving.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await api.submitGrade(answer.answerId, {
        notes: notes.trim() || undefined,
        scores: criteria.map((c) => ({
          criterionKey: c.key,
          pointsAwarded: Number(points[c.key]),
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
    <Card as="section" aria-labelledby="g-score">
      <form className="stack" onSubmit={submit} noValidate>
        <div className="score-head">
          <h2 id="g-score">Your scores</h2>
          <span className="score-total" aria-live="polite">
            {total} / {answer.rubric.maxScore}
          </span>
        </div>
        <ol className="criteria grade-criteria">
          {criteria.map((c) => (
            <li key={c.key}>
              <div className="crit-head">
                <strong>{c.description}</strong>
                <span className="crit-points">
                  <Input
                    label={`Points for: ${c.description}`}
                    hideLabel
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={c.points}
                    step={0.5}
                    placeholder="–"
                    value={points[c.key] ?? ''}
                    error={fieldError(c.key, c.points)}
                    onChange={(e) => setPoints({ ...points, [c.key]: e.target.value })}
                  />
                  <span>/ {c.points}</span>
                </span>
              </div>
              <p className="small">
                <span className="muted">Accept:</span> {c.acceptablePhrasings.join(' · ')}
              </p>
              {c.commonMisconceptions.length > 0 && (
                <p className="small">
                  <span className="muted">Don't accept:</span> {c.commonMisconceptions.join(' · ')}
                </p>
              )}
              <Input
                label="Comment (optional)"
                hideLabel
                placeholder="Comment (optional)"
                className="crit-comment"
                maxLength={1000}
                value={comments[c.key] ?? ''}
                onChange={(e) => setComments({ ...comments, [c.key]: e.target.value })}
              />
            </li>
          ))}
        </ol>
        <Textarea
          label="Notes on the whole answer (optional)"
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <div className="row">
          <Button type="submit" variant="primary" busy={busy} busyText="Saving...">
            Save grade and go to next
          </Button>
          <span className="muted small">Grades can't be changed after saving.</span>
        </div>
      </form>
    </Card>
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
      setMsg({ tone: 'success', text: 'Term check saved.' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card as="section" aria-labelledby="g-terms">
      <form className="stack" onSubmit={save}>
        <div>
          <h2 id="g-terms">Transcript check</h2>
          <p className="muted small">
            Tick any technical word the student said that the transcript got wrong. This measures
            transcription accuracy and doesn't affect the score.
          </p>
        </div>
        {terms.length > 0 && (
          <fieldset className="term-grid">
            <legend className="sr-only">Technical words the transcript got wrong</legend>
            {terms.map((t) => (
              <Checkbox key={t} label={t} checked={missed.has(t)} onChange={() => toggle(t)} />
            ))}
          </fieldset>
        )}
        <Input
          label="Other words it got wrong"
          hint="Separate with commas"
          value={other}
          onChange={(e) => setOther(e.target.value)}
        />
        <Textarea
          label="Notes (optional)"
          maxLength={2000}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <div>
          <Button type="submit" busy={busy} busyText="Saving...">
            Save transcript check
          </Button>
        </div>
      </form>
    </Card>
  );
}
