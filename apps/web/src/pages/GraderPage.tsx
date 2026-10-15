import { useState } from 'react';
import type { GraderSummary } from '@cleartech/shared';
import { api, errorMessage, type GradingQueueItem } from '../lib/api.ts';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Page,
  Select,
  Textarea,
} from '../components/ui/index.ts';

/**
 * Blinded human grading for the research question.
 * The grader never sees the AI score or the other grader's score.
 */
export function GraderPage() {
  const [token, setToken] = useState('');
  const [graders, setGraders] = useState<GraderSummary[]>([]);
  const [graderId, setGraderId] = useState('');
  const [queue, setQueue] = useState<GradingQueueItem[]>([]);
  const [points, setPoints] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const current = queue[0];

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      setGraders(await api.graders(token));
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function load(id: string) {
    setGraderId(id);
    setPoints({});
    setMsg(null);
    try {
      setQueue(id ? await api.gradingQueue(token, id) : []);
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!current) return;
    setBusy(true);
    try {
      await api.submitHumanGrade(token, current.id, {
        graderId,
        notes: notes || undefined,
        scores: current.rubric.criteria.map((c) => ({
          criterionKey: c.key,
          pointsAwarded: points[c.key] ?? 0,
        })),
      });
      setNotes('');
      setPoints({});
      setQueue(queue.slice(1));
      setMsg({ tone: 'success', text: 'Saved.' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Human grading">
      <Card>
        <form className="row" onSubmit={connect}>
          <Input
            label="Admin token"
            hideLabel
            type="password"
            placeholder="Admin token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <Button type="submit" busy={busy && graders.length === 0} busyText="Connecting...">
            Connect
          </Button>
          {graders.length > 0 && (
            <Select
              label="Grader"
              hideLabel
              value={graderId}
              onChange={(e) => void load(e.target.value)}
            >
              <option value="">Choose grader...</option>
              {graders.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.displayName ?? g.email}
                </option>
              ))}
            </Select>
          )}
        </form>
      </Card>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {graderId && !current && (
        <EmptyState title="Queue empty" message="Nothing left to grade. Nice work!" />
      )}

      {current && (
        <Card as="article" aria-labelledby="grade-q">
          <div className="row">
            <Badge>{queue.length} remaining</Badge>
            <Badge>{current.question.track}</Badge>
            <Badge>rubric v{current.rubric.version}</Badge>
          </div>
          <h2 id="grade-q">{current.question.title}</h2>
          <p className="prompt">{current.question.prompt}</p>
          <h3>Transcript</h3>
          <p className="transcript">{current.transcript?.text}</p>
          <details>
            <summary>Reference answer</summary>
            <p>{current.rubric.referenceAnswer}</p>
          </details>
          <form className="stack" onSubmit={submit}>
            <ul className="criteria">
              {current.rubric.criteria.map((c) => (
                <li key={c.key}>
                  <div className="crit-head">
                    <strong>{c.description}</strong>
                    <Input
                      label={`Points for: ${c.description}`}
                      hideLabel
                      type="number"
                      min={0}
                      max={c.points}
                      step={0.5}
                      value={points[c.key] ?? 0}
                      onChange={(e) => setPoints({ ...points, [c.key]: Number(e.target.value) })}
                    />
                    <span>/ {c.points}</span>
                  </div>
                  <p className="small muted">Accept: {c.acceptablePhrasings.join(' | ')}</p>
                  {c.commonMisconceptions.length > 0 && (
                    <p className="small muted">
                      Do not accept: {c.commonMisconceptions.join(' | ')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <Textarea
              label="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <Button type="submit" variant="primary" busy={busy} busyText="Saving...">
              Save grade
            </Button>
          </form>
        </Card>
      )}
    </Page>
  );
}
