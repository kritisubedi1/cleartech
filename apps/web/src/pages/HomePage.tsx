import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { TRACK_LABELS, TRACKS, type ProfileResponse, type Track } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import { MIC_CHECKED_KEY } from '../lib/microphone.ts';
import { INTERVIEW_CALL } from '../lib/features.ts';
import { INTERVIEWERS } from '../lib/interviewers.ts';
import { InterviewerFace } from '../components/InterviewerFace.tsx';
import { ClipboardIcon, DownloadIcon, MicIcon } from '../components/icons.tsx';
import { Alert, Button, ErrorState, Loading, usePageTitle } from '../components/ui/index.ts';

// one line about each topic, and a marker-style picture
const TOPIC_INFO: Record<Track, { about: string; bank: number; icon: ReactNode }> = {
  DSA: {
    bank: 8,
    about: 'Lists, trees, graphs and the classic interview problems.',
    icon: (
      <>
        <circle cx="21" cy="9" r="4" />
        <circle cx="11" cy="31" r="4" />
        <circle cx="31" cy="31" r="4" />
        <path d="M18.5 12.5 13.5 27.5M23.5 12.5l5 15" />
      </>
    ),
  },
  COMPLEXITY: {
    bank: 7,
    about: 'Explain time and space cost out loud, step by step.',
    icon: <path d="M6 36V6M6 36h30M9 33c8-1 14-6 18-14s5-11 8-13M9 33c10 0 18-2 26-8" />,
  },
  OOD: {
    bank: 7,
    about: 'Classes, interfaces and when to use which pattern.',
    icon: (
      <>
        <rect x="13" y="4" width="16" height="12" rx="2" />
        <rect x="4" y="26" width="14" height="11" rx="2" />
        <rect x="24" y="26" width="14" height="11" rx="2" />
        <path d="M21 16v5M11 26v-5h20v5" />
      </>
    ),
  },
  SYSTEMS: {
    bank: 8,
    about: 'Processes, threads, memory and networking fundamentals.',
    icon: (
      <>
        <rect x="10" y="10" width="22" height="22" rx="3" />
        <rect x="16" y="16" width="10" height="10" rx="1" />
        <path d="M15 4v6M21 4v6M27 4v6M15 32v6M21 32v6M27 32v6M4 15h6M4 21h6M4 27h6M32 15h6M32 21h6M32 27h6" />
      </>
    ),
  },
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

  function startResume() {
    nav(sessionStorage.getItem(MIC_CHECKED_KEY) ? '/resume-interview' : '/setup?next=resume');
  }

  // evaluators don't practise; their home is the grading list (the admin's is the overview)
  if (profile?.role === 'ADMIN') return <Navigate to="/admin" replace />;
  if (profile && profile.role !== 'PARTICIPANT') return <Navigate to="/grader" replace />;
  if (profile?.consentRequired) return <Navigate to="/consent" replace />;

  return (
    <>
      {INTERVIEW_CALL ? (
        <section className="home-stage home-stage-call" aria-labelledby="home-title">
          <div className="home-stage-text">
            <h1 id="home-title">Practise your interview out loud.</h1>
            <p className="home-lede">Answer like it's the real thing, then see what to work on.</p>
            <div className="home-cta">
              <Button
                variant="primary"
                onClick={() =>
                  document.getElementById('topics')?.scrollIntoView({ behavior: 'smooth' })
                }
              >
                Choose a topic
              </Button>
              <Button onClick={startResume}>Resume interview</Button>
            </div>
            <ul className="home-perks">
              <li>
                <MicIcon />
                Voice or video
              </li>
              <li>
                <DownloadIcon />
                Download your recording
              </li>
              <li>
                <ClipboardIcon />
                Feedback on every answer
              </li>
            </ul>
          </div>
          <div className="home-call-preview" aria-hidden="true">
            <InterviewerFace look={INTERVIEWERS[0].look} />
            <span className="home-call-plate">Alex, AI interviewer</span>
            <span className="home-call-self">You</span>
          </div>
        </section>
      ) : (
        <section className="home-stage" aria-labelledby="home-title">
          <div className="home-stage-text">
            <h1 id="home-title">Ready for a practice round?</h1>
            <p className="home-lede">
              Pick a topic and answer four questions out loud. Each answer gets two separate
              results: what you said is marked, how you said it is noted but never scored.
            </p>
          </div>
          <ol className="home-flow" aria-label="How a round goes">
            <li>
              <strong>Mic check</strong>
              <span>About a minute</span>
            </li>
            <li>
              <strong>Four questions</strong>
              <span>Answer out loud</span>
            </li>
            <li>
              <strong>Your report</strong>
              <span>Every mark explained</span>
            </li>
          </ol>
        </section>
      )}

      {profile && INTERVIEW_CALL && (
        <section className="home-resume" aria-labelledby="home-resume-title">
          <span className="home-resume-icon" aria-hidden="true">
            <ClipboardIcon />
          </span>
          <div>
            <h2 id="home-resume-title">Resume interview</h2>
            <p>Questions about your own projects, with follow-ups. Feedback at the end.</p>
          </div>
          <Button
            variant="primary"
            onClick={startResume}
            disabled={starting !== null}
            aria-label="Start resume interview"
          >
            Start
          </Button>
        </section>
      )}

      <div className="home-head" id="topics">
        <h2>Choose a topic</h2>
        <p>Four questions, each with its own time limit.</p>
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
        <ul className="home-topics">
          {TRACKS.map((t, i) => (
            <li key={t}>
              <button
                type="button"
                className={`home-topic home-topic-${i + 1}`}
                onClick={() => choose(t)}
                disabled={starting !== null}
                aria-describedby={`topic-about-${t}`}
              >
                <svg viewBox="0 0 42 42" aria-hidden="true">
                  {TOPIC_INFO[t].icon}
                </svg>
                <span className="home-topic-name">{TRACK_LABELS[t]}</span>
                <span className="home-topic-about" id={`topic-about-${t}`}>
                  {TOPIC_INFO[t].about}
                </span>
                <span className="home-topic-foot">
                  <span className="home-topic-meta">
                    {TOPIC_INFO[t].bank} questions in the bank
                  </span>
                  <span className="home-topic-go">{starting === t ? 'Starting...' : 'Start'}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
