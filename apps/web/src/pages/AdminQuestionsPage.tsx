import { useMemo, useState } from 'react';
import { TRACK_LABELS, TRACKS, type Track } from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { useAdminData } from '../lib/admin.ts';
import { TRACK_CLASS, TRACK_SHORT } from '../lib/tracks.ts';
import { AdminGate, AdminHead, RefreshButton } from '../components/AdminBits.tsx';

const LEVEL = ['', 'Easy', 'Medium', 'Hard'];
const RUBRIC_TONE: Record<string, string> = {
  LOCKED: 'is-ok',
  IN_REVIEW: 'is-warn',
  DRAFT: 'is-busy',
  RETIRED: '',
};
const RUBRIC_LABEL: Record<string, string> = {
  LOCKED: 'Locked',
  IN_REVIEW: 'In review',
  DRAFT: 'Draft',
  RETIRED: 'Retired',
};
const mins = (sec: number) => (sec % 60 === 0 ? `${sec / 60} min` : `${(sec / 60).toFixed(1)} min`);

/** The question bank as it is in the database, with each question's current rubric. Read only. */
export function AdminQuestionsPage() {
  const { data, error, loadedAt, busy, refresh } = useAdminData(api.consoleQuestions);
  const [topic, setTopic] = useState<Track | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const perTopic = useMemo(() => {
    const out = { DSA: 0, COMPLEXITY: 0, OOD: 0, SYSTEMS: 0 } as Record<Track, number>;
    for (const q of data ?? []) out[q.track] += 1;
    return out;
  }, [data]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter(
      (x) =>
        (topic === 'ALL' || x.track === topic) &&
        (!q || x.title.toLowerCase().includes(q) || x.slug.toLowerCase().includes(q)),
    );
  }, [data, topic, query]);

  const notLocked = (data ?? []).filter((q) => q.isActive && q.rubricStatus !== 'LOCKED').length;

  return (
    <div className="gd ad">
      <AdminHead
        title="Question bank"
        intro="Questions and their current rubric. Edit them in question-bank/*.yaml, then run the seed."
      >
        <RefreshButton loadedAt={loadedAt} busy={busy} onClick={refresh} />
      </AdminHead>
      <AdminGate error={error} ready={data !== null} onRetry={refresh} />

      {data && notLocked > 0 && (
        <p className="ad-warnbar" role="status">
          {notLocked} live {notLocked === 1 ? 'question has' : 'questions have'} a rubric that is
          not locked. Only locked rubrics are used for grading.
        </p>
      )}

      {data && (
        <section className="gd-panel" aria-labelledby="ad-q-h">
          <div className="gd-tools">
            <h2 id="ad-q-h">{data.length} questions</h2>
            <div className="gd-chips" role="group" aria-label="Filter by topic">
              <button type="button" aria-pressed={topic === 'ALL'} onClick={() => setTopic('ALL')}>
                All <small>{data.length}</small>
              </button>
              {TRACKS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={topic === t}
                  onClick={() => setTopic(t)}
                >
                  {TRACK_SHORT[t]} <small>{perTopic[t]}</small>
                </button>
              ))}
            </div>
            <label className="gd-search">
              <span className="sr-only">Search questions</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                type="search"
                placeholder="Title or slug"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          {rows.length === 0 ? (
            <p className="gd-none">No questions match.</p>
          ) : (
            <div className="ad-scroll">
              <table className="gd-table ad-table">
                <thead>
                  <tr>
                    <th scope="col">Question</th>
                    <th scope="col">Topic</th>
                    <th scope="col">Level</th>
                    <th scope="col" className="num">
                      Time
                    </th>
                    <th scope="col">Rubric</th>
                    <th scope="col" className="num">
                      Points
                    </th>
                    <th scope="col" className="num">
                      Answers
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((q) => (
                    <tr key={q.slug} className={q.isActive ? undefined : 'is-off'}>
                      <td data-label="Question">
                        <span className="ad-qtitle">
                          <strong>{q.title}</strong>
                          <span>
                            {q.slug}
                            {!q.isActive && ' · not live'}
                          </span>
                        </span>
                      </td>
                      <td data-label="Topic">
                        <span
                          className={`gd-topic ${TRACK_CLASS[q.track]}`}
                          title={TRACK_LABELS[q.track]}
                        >
                          {TRACK_SHORT[q.track]}
                        </span>
                      </td>
                      <td data-label="Level">{LEVEL[q.difficulty] ?? q.difficulty}</td>
                      <td data-label="Time" className="num">
                        {mins(q.timeLimitSec)}
                      </td>
                      <td data-label="Rubric">
                        {q.rubricStatus ? (
                          <span className={`ad-pill ${RUBRIC_TONE[q.rubricStatus]}`}>
                            v{q.rubricVersion} {RUBRIC_LABEL[q.rubricStatus]}
                          </span>
                        ) : (
                          <span className="ad-pill is-bad">No rubric</span>
                        )}
                      </td>
                      <td data-label="Points" className="num">
                        {q.maxScore ?? 'n/a'}
                        <small> · {q.criteria} criteria</small>
                      </td>
                      <td data-label="Answers" className="num">
                        {q.answers}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
