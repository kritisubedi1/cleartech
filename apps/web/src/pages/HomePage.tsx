import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  TRACK_LABELS,
  TRACKS,
  type ProfileResponse,
  type SessionResponse,
  type Track,
} from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';

export function HomePage() {
  const nav = useNavigate();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [track, setTrack] = useState<Track>('DSA');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.profile().then(setProfile, (e) => setError(errorMessage(e)));
  }, []);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s: SessionResponse = await api.startSession({ track });
      sessionStorage.setItem(`session:${s.sessionId}`, JSON.stringify(s));
      nav(`/session/${s.sessionId}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (profile?.consentRequired) return <Navigate to="/consent" replace />;

  return (
    <form className="card narrow" onSubmit={start}>
      <h1>Start a practice interview</h1>
      <p className="muted">
        You will answer a few spoken questions. You get two separate results: how correct your
        answer was, and how you delivered it. One never affects the other.
      </p>
      {profile && (
        <p className="small muted">
          Your participant code: <strong>{profile.participantCode}</strong>
        </p>
      )}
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
      <button className="primary" disabled={busy || !profile}>
        {busy ? 'Starting...' : 'Start'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
