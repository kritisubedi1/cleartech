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
import { TwoLanes } from '../components/TwoLanes.tsx';
import { Alert, Button, Card, Select } from '../components/ui/index.ts';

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
    <div className="page">
      <header className="hero">
        <h1>Practice technical interviews out loud</h1>
        <p className="lede">
          Answer real interview questions by speaking. You get two separate results, and how you
          speak never changes your score.
        </p>
      </header>

      <TwoLanes />

      <Card className="start-card">
        <form className="stack" onSubmit={start}>
          <h2>Start a practice interview</h2>
          {profile && (
            <p className="small muted">
              Your participant code is <strong>{profile.participantCode}</strong>
            </p>
          )}
          <Select label="Topic" value={track} onChange={(e) => setTrack(e.target.value as Track)}>
            {TRACKS.map((t) => (
              <option key={t} value={t}>
                {TRACK_LABELS[t]}
              </option>
            ))}
          </Select>
          <Button
            type="submit"
            variant="primary"
            busy={busy}
            busyText="Starting..."
            disabled={!profile}
          >
            Start interview
          </Button>
          {error && <Alert tone="error">{error}</Alert>}
        </form>
      </Card>
    </div>
  );
}
