import { useMemo, useState } from 'react';
import { TRACK_LABELS, type ConsoleParticipant } from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { timeAgo, useAdminData } from '../lib/admin.ts';
import { TRACK_CLASS, TRACK_SHORT } from '../lib/tracks.ts';
import { AdminGate, AdminHead, RefreshButton } from '../components/AdminBits.tsx';

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

type Filter = 'all' | 'consented' | 'no-consent' | 'failed';
type SortKey = 'code' | 'answers' | 'last';

/** Every participant by code: consent, rounds, answers and activity. Read only. */
export function AdminParticipantsPage() {
  const { data, error, loadedAt, busy, refresh } = useAdminData(api.consoleParticipants);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('code');

  const counts = useMemo(() => {
    const all = data ?? [];
    return {
      all: all.length,
      consented: all.filter((p) => p.consentGivenAt).length,
      'no-consent': all.filter((p) => !p.consentGivenAt).length,
      failed: all.filter((p) => p.failedAnswers > 0).length,
    } satisfies Record<Filter, number>;
  }, [data]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const keep = (p: ConsoleParticipant) =>
      (filter === 'all' ||
        (filter === 'consented' && p.consentGivenAt) ||
        (filter === 'no-consent' && !p.consentGivenAt) ||
        (filter === 'failed' && p.failedAnswers > 0)) &&
      (!q || p.participantCode.toLowerCase().includes(q));
    const order = (a: ConsoleParticipant, b: ConsoleParticipant) =>
      sort === 'answers'
        ? b.answers - a.answers
        : sort === 'last'
          ? (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? '')
          : a.participantCode.localeCompare(b.participantCode, undefined, { numeric: true });
    return (data ?? []).filter(keep).sort(order);
  }, [data, filter, query, sort]);

  const FILTERS: [Filter, string][] = [
    ['all', 'All'],
    ['consented', 'Consented'],
    ['no-consent', 'No consent yet'],
    ['failed', 'Has a failed answer'],
  ];

  return (
    <div className="gd ad">
      <AdminHead
        title="Participants"
        intro="Each student by participant code. Names and emails are never shown here."
      >
        <RefreshButton loadedAt={loadedAt} busy={busy} onClick={refresh} />
      </AdminHead>
      <AdminGate error={error} ready={data !== null} onRetry={refresh} />

      {data && (
        <section className="gd-panel" aria-labelledby="ad-p-h">
          <h2 id="ad-p-h" className="sr-only">
            Participant list
          </h2>
          <div className="gd-tools">
            <div className="gd-chips" role="group" aria-label="Filter participants">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label} <small>{counts[key]}</small>
                </button>
              ))}
            </div>
            <label className="ad-sort">
              <span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                <option value="code">Code</option>
                <option value="answers">Most answers</option>
                <option value="last">Last active</option>
              </select>
            </label>
            <label className="gd-search">
              <span className="sr-only">Search by participant code</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                type="search"
                placeholder="Participant code"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          {rows.length === 0 ? (
            <p className="gd-none">
              {data.length === 0
                ? 'No participants yet. They show up after their first log in.'
                : 'No participants match. Try another filter.'}
            </p>
          ) : (
            <div className="ad-scroll">
              <table className="gd-table ad-table">
                <thead>
                  <tr>
                    <th scope="col">Participant</th>
                    <th scope="col">Consent</th>
                    <th scope="col" className="num">
                      Rounds
                    </th>
                    <th scope="col" className="num">
                      Answers
                    </th>
                    <th scope="col">Topics</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Last active</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.participantCode}>
                      <td data-label="Participant">
                        <span className="gd-code">{p.participantCode}</span>
                      </td>
                      <td data-label="Consent">
                        {p.consentGivenAt ? (
                          <span
                            className="ad-pill is-ok"
                            title={`Version ${p.consentVersion ?? '?'}`}
                          >
                            Given
                          </span>
                        ) : (
                          <span className="ad-pill is-warn">Not yet</span>
                        )}
                      </td>
                      <td data-label="Rounds" className="num">
                        {p.completedRounds}
                        <small> / {p.rounds}</small>
                      </td>
                      <td data-label="Answers" className="num">
                        {p.answers}
                        {p.failedAnswers > 0 && (
                          <small className="ad-bad"> ({p.failedAnswers} failed)</small>
                        )}
                      </td>
                      <td data-label="Topics">
                        <span className="ad-topics">
                          {p.tracks.length === 0 ? (
                            <span className="muted">None yet</span>
                          ) : (
                            p.tracks.map((t) => (
                              <span
                                key={t}
                                className={`gd-topic ${TRACK_CLASS[t]}`}
                                title={TRACK_LABELS[t]}
                              >
                                {TRACK_SHORT[t]}
                              </span>
                            ))
                          )}
                        </span>
                      </td>
                      <td data-label="Joined" className="gd-when">
                        {dateFmt.format(new Date(p.joinedAt))}
                      </td>
                      <td data-label="Last active" className="gd-when">
                        {p.lastActiveAt ? timeAgo(p.lastActiveAt) : 'Never'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="ad-foot">
            Showing {rows.length} of {data.length}. Rounds shows finished out of started.
          </p>
        </section>
      )}
    </div>
  );
}
