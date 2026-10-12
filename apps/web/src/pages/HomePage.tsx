import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TRACK_LABELS, TRACKS, type SessionResponse, type Track } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';

export function HomePage() {
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [track, setTrack] = useState<Track>('DSA');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s: SessionResponse = await api.startSession({ participantCode: code.trim(), track });
      sessionStorage.setItem(`session:${s.sessionId}`, JSON.stringify(s));
      nav(`/session/${s.sessionId}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card narrow" onSubmit={start}>
      <h1>Start a practice interview</h1>
      <p className="muted">
        You will answer a few spoken questions. You get two separate results: how correct your answer was, and how you
        delivered it. One never affects the other.
      </p>
      <label>
        Participant code
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. P07" minLength={3} required />
      </label>
      <label>
        Track
        <select value={track} onChange={(e) => setTrack(e.target.value as Track)}>
          {TRACKS.map((t) => (
            <option key={t} value={t}>
              {TRACK_LABELS[t]}
            </option>
          ))}
        </select>
      </label>
      <button className="primary" disabled={busy}>
        {busy ? 'Starting...' : 'Start'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
