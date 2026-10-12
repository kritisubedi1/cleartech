import { useState } from 'react';
import type { GraderSummary } from '@cleartech/shared';
import { api, errorMessage, type GradingQueueItem } from '../lib/api.ts';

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
  const [msg, setMsg] = useState<string | null>(null);

  const current = queue[0];

  async function connect() {
    setMsg(null);
    try {
      setGraders(await api.graders(token));
    } catch (e) {
      setMsg(errorMessage(e));
    }
  }

  async function load(id: string) {
    setGraderId(id);
    setPoints({});
    setQueue(id ? await api.gradingQueue(token, id) : []);
  }

  async function submit() {
    if (!current) return;
    try {
      await api.submitHumanGrade(token, current.id, {
        graderId,
        notes: notes || undefined,
        scores: current.rubric.criteria.map((c) => ({ criterionKey: c.key, pointsAwarded: points[c.key] ?? 0 })),
      });
      setNotes('');
      setPoints({});
      setQueue(queue.slice(1));
      setMsg('Saved.');
    } catch (e) {
      setMsg(errorMessage(e));
    }
  }

  return (
    <div className="stack">
      <h1>Human grading</h1>
      <div className="card row">
        <input type="password" placeholder="Admin token" value={token} onChange={(e) => setToken(e.target.value)} />
        <button onClick={connect}>Connect</button>
        {graders.length > 0 && (
          <select value={graderId} onChange={(e) => load(e.target.value)}>
            <option value="">Choose grader...</option>
            {graders.map((g) => (
              <option key={g.id} value={g.id}>
                {g.displayName ?? g.email}
              </option>
            ))}
          </select>
        )}
      </div>
      {msg && <p className="status">{msg}</p>}
      {graderId && !current && <p className="card">Queue empty. Nothing left to grade.</p>}
      {current && (
        <article className="card">
          <p className="eyebrow">
            {queue.length} remaining · {current.question.track} · rubric v{current.rubric.version}
          </p>
          <h2>{current.question.title}</h2>
          <p className="prompt">{current.question.prompt}</p>
          <h3>Transcript</h3>
          <p className="transcript">{current.transcript?.text}</p>
          <details>
            <summary>Reference answer</summary>
            <p>{current.rubric.referenceAnswer}</p>
          </details>
          <ul className="criteria">
            {current.rubric.criteria.map((c) => (
              <li key={c.key}>
                <div className="crit-head">
                  <strong>{c.description}</strong>
                  <input
                    type="number" min={0} max={c.points} step={0.5}
                    value={points[c.key] ?? 0}
                    onChange={(e) => setPoints({ ...points, [c.key]: Number(e.target.value) })}
                  />
                  <span>/ {c.points}</span>
                </div>
                <p className="small muted">Accept: {c.acceptablePhrasings.join(' | ')}</p>
                {c.commonMisconceptions.length > 0 && (
                  <p className="small muted">Do not accept: {c.commonMisconceptions.join(' | ')}</p>
                )}
              </li>
            ))}
          </ul>
          <textarea placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button className="primary" onClick={submit}>
            Save grade
          </button>
        </article>
      )}
    </div>
  );
}
