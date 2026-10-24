import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { TRACK_LABELS, TRACKS, type ProfileResponse, type Track } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { MIC_CHECKED_KEY } from '../lib/microphone.ts';
import { Wave } from '../components/Wave.tsx';
import { Alert, Button, ErrorState, Loading, usePageTitle } from '../components/ui/index.ts';

// short label and one line about each topic
const TOPIC_INFO: Record<Track, { abbr: string; about: string }> = {
  DSA: { abbr: 'DS', about: 'Lists, trees, graphs and the classic interview problems.' },
  COMPLEXITY: { abbr: 'O(n)', about: 'Explain time and space cost out loud, step by step.' },
  OOD: { abbr: 'OO', about: 'Classes, interfaces and when to use which pattern.' },
  SYSTEMS: { abbr: 'OS', about: 'Processes, threads, memory and networking fundamentals.' },
};

export function HomePage() {
  usePageTitle('Practice interview');
  const nav = useNavigate();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [starting, setStarting] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    api.profile().then(setProfile, (e) => setLoadError(errorMessage(e)));
  }, []);

  // first topic in this visit goes through the mic check; after that, straight in
  function choose(track: Track) {
    if (sessionStorage.getItem(MIC_CHECKED_KEY)) void start(track);
    else nav(`/setup?track=${track}`);
  }

  async function start(track: Track) {
    setStarting(track);
    setError(null);
    try {
      const s = await api.startSession({ track });
      sessionStorage.setItem(`session:${s.sessionId}`, JSON.stringify(s));
      nav(`/session/${s.sessionId}`);
    } catch (err) {
      setError(errorMessage(err));
      setStarting(null);
    }
  }

  // evaluators don't practise; their home is the grading list
  if (profile && profile.role !== 'PARTICIPANT') return <Navigate to="/grader" replace />;
  if (profile?.consentRequired) return <Navigate to="/consent" replace />;

  return (
    <>
      <section className="page-banner">
        <div>
          <h1>Practice interview</h1>
          <p className="lede">
            Answer technical questions out loud, like on the day. You get two separate results: a
            rubric score for what you said, and notes on how you said it.
          </p>
          <div className="stats">
            <span>
              <strong>{TRACKS.length}</strong>topics
            </span>
            <span>
              <strong>2</strong>separate results
            </span>
          </div>
        </div>
        <Wave />
      </section>

      <div className="section-title">
        <h2>Choose a topic</h2>
        <span className="muted small">Each question has its own time limit</span>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {loadError && (
        <ErrorState
          title="We couldn't load your account"
          message={`${loadError} Check your connection and try again.`}
          action={
            <Button variant="primary" onClick={() => window.location.reload()}>
              Try again
            </Button>
          }
        />
      )}
      {!profile && !loadError && <Loading text="Loading topics..." />}
      {profile && (
        <div className="topics">
          {TRACKS.map((t) => (
            <article className="topic" key={t} aria-labelledby={`topic-${t}`}>
              <span className="topic-icon" aria-hidden="true">
                {TOPIC_INFO[t].abbr}
              </span>
              <div>
                <h3 id={`topic-${t}`}>{TRACK_LABELS[t]}</h3>
                <p>{TOPIC_INFO[t].about}</p>
              </div>
              <Button
                variant="primary"
                size="sm"
                busy={starting === t}
                busyText="Starting..."
                disabled={starting !== null}
                onClick={() => choose(t)}
                aria-label={`Start ${TRACK_LABELS[t]}`}
              >
                Start
              </Button>
            </article>
          ))}
        </div>
      )}

      <div className="inline-links">
        <Link to="/setup">Test your microphone</Link>
        <Link to="/how-scoring-works">How scoring works</Link>
        <Link to="/your-data">What happens to your recordings</Link>
      </div>
    </>
  );
}
