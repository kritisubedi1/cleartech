import { Link, Navigate } from 'react-router-dom';
import { TRACK_LABELS, TRACKS } from '@cleartech/shared';
import { useAuth } from '../lib/auth-context.ts';
import { useInView } from '../lib/useInView.ts';
import { BrandMark } from '../components/BrandMark.tsx';
import { MarginMark } from '../components/MarginMark.tsx';
import { RobotScene } from '../components/RobotScene.tsx';
import { LinkButton, usePageTitle } from '../components/ui/index.ts';
import { INTERVIEW_CALL } from '../lib/features.ts';

// bar heights (0 to 1) for the recording wave
const WAVE = [0.35, 0.6, 0.45, 0.85, 0.5, 1, 0.7, 0.4, 0.9, 0.55, 0.75, 0.35, 0.65, 0.95, 0.5, 0.3, 0.8, 0.6];

// what the app does (keep every line true)
const FEATURES = [
  {
    title: 'Speak, don\'t type',
    text: 'Answer each question out loud, the way you would in a real technical interview.',
    icon: (
      <>
        <rect x="15" y="5" width="12" height="20" rx="6" />
        <path d="M9 20a12 12 0 0 0 24 0M21 32v5" />
      </>
    ),
  },
  {
    title: 'Turned into text',
    text: 'Your recording is transcribed automatically, so you can read back exactly what you said.',
    icon: <path d="M8 11h26M8 19h26M8 27h18M8 35h12" />,
  },
  {
    title: 'Locked rubrics',
    text: 'Every question has a marking guide written by people and locked before anyone practises.',
    icon: (
      <>
        <rect x="9" y="18" width="24" height="18" rx="3" />
        <path d="M14 18v-5a7 7 0 0 1 14 0v5" />
      </>
    ),
  },
  {
    title: 'Proof for every mark',
    text: 'Each mark points to the words in your answer that earned it. No mystery scores.',
    icon: (
      <>
        <path d="M7 13h28M7 21h14M7 29h28" />
        <path d="M24 17h11v8H24z" />
      </>
    ),
  },
  {
    title: 'Delivery notes',
    text: 'Pace, filler words and long pauses are shown to help you improve, but never scored.',
    icon: <path d="M6 21h4l3-8 4 16 4-20 4 18 3-10 3 4h5" />,
  },
  {
    title: 'Four topics',
    text: 'Data structures, complexity analysis, object-oriented design and systems basics.',
    icon: (
      <>
        <rect x="6" y="6" width="13" height="13" rx="2" />
        <rect x="23" y="6" width="13" height="13" rx="2" />
        <rect x="6" y="23" width="13" height="13" rx="2" />
        <rect x="23" y="23" width="13" height="13" rx="2" />
      </>
    ),
  },
];

// with the interview call on: the same short tiles, showing the call features too
const CALL_FEATURES = [
  {
    title: 'AI interviewer',
    text: 'Questions asked out loud, like a video call.',
    icon: (
      <>
        <circle cx="21" cy="15" r="7" />
        <path d="M8 37c2-8 7-12 13-12s11 4 13 12" />
      </>
    ),
  },
  {
    title: 'Resume interview',
    text: 'Questions about your own projects, with follow-ups.',
    icon: (
      <>
        <rect x="9" y="5" width="24" height="32" rx="3" />
        <path d="M15 14h12M15 21h12M15 28h7" />
      </>
    ),
  },
  {
    title: 'Voice or video',
    text: 'Record yourself and download the video.',
    icon: (
      <>
        <rect x="5" y="12" width="22" height="18" rx="3" />
        <path d="M27 18l10-6v18l-10-6z" />
      </>
    ),
  },
  FEATURES[3],
  FEATURES[4],
  {
    title: 'My progress',
    text: 'See your scores and pace change over time.',
    icon: <path d="M7 35V7M7 35h28M12 28l7-8 6 5 9-12" />,
  },
];

// questions students ask before a session (answers match the consent form)
const FAQ = [
  {
    q: 'Does this affect my course grade?',
    a: 'No. Taking part is voluntary and does not affect any course grade.',
  },
  {
    q: 'What do I need?',
    a: 'Your @mun.ca email, a microphone, and Chrome or Safari. A session is four questions and takes about 30 to 40 minutes.',
  },
  {
    q: 'Who marks my answer?',
    a: 'An AI model marks each answer against a rubric that the team wrote and locked in advance. During the pilot, two people also mark the same transcripts, without seeing the AI score, so we can check how well it agrees.',
  },
  {
    q: 'What happens to my recording?',
    a: 'It is sent for transcription and then deleted, both on our server and at the transcription service. Only the text is kept, under a participant code instead of your name.',
  },
];

// capstone team (photos only with each person's OK)
const TEAM = [
  {
    name: 'Kriti Subedi',
    role: 'Team member',
    focus: 'Security and privacy, pilot setup, accessibility testing',
    initials: 'KS',
    photo: '/team/kriti.jpg',
  },
  {
    name: 'Swapnali Kudale',
    role: 'Team member',
    focus: 'AI grading checks and the pilot plan',
    initials: 'SK',
    photo: '',
  },
  {
    name: 'Yixuan Liu',
    role: 'Team member',
    focus: 'Transcription and delivery metrics',
    initials: 'YL',
    photo: '',
  },
  {
    name: 'Dr. Jingrong Wang',
    role: 'Supervisor',
    focus: 'Supervises the capstone project',
    initials: 'JW',
    photo: '',
  },
];

// marker-style pictures for the four steps
const STEPS = [
  {
    label: 'Pick a topic',
    desc: 'Choose one of four technical tracks.',
    icon: (
      <>
        <rect x="6" y="6" width="13" height="13" rx="2" />
        <rect x="23" y="6" width="13" height="13" rx="2" />
        <rect x="6" y="23" width="13" height="13" rx="2" />
        <rect x="23" y="23" width="13" height="13" rx="2" />
      </>
    ),
  },
  {
    label: 'Answer out loud',
    desc: INTERVIEW_CALL
      ? 'Talk to the AI interviewer, voice or video.'
      : 'Record your answer right in the browser.',
    icon: (
      <>
        <rect x="15" y="4" width="12" height="21" rx="6" />
        <path d="M9 20 C 9 29, 33 29, 33 20 M21 29 V 37 M14 37 H 28" />
      </>
    ),
  },
  {
    label: 'Turned into text',
    desc: 'Your speech is transcribed automatically.',
    icon: <path d="M6 10 H 36 M6 18 H 30 M6 26 H 34 M6 34 H 22" />,
  },
  {
    label: 'Marked line by line',
    desc: 'Each rubric point is marked, with the words that earned it.',
    icon: <path d="M6 22 C 10 25, 13 29, 15 33 C 21 21, 27 13, 36 7" />,
  },
];

export function LandingPage() {
  usePageTitle('Practise technical interviews out loud');
  const { status } = useAuth();
  const [howRef, howIn] = useInView<HTMLElement>();
  const [twoRef, twoIn] = useInView<HTMLElement>();
  const [factsRef, factsIn] = useInView<HTMLElement>();
  const [featRef, featIn] = useInView<HTMLElement>(0.2);
  if (status === 'in') return <Navigate to="/" replace />;

  return (
    <div className="lp">
      <header className="lp-top">
        <span className="lp-brand">
          <BrandMark />
          ClearTech
        </span>
        <nav className="lp-nav" aria-label="Page sections">
          <a href="#how">How it works</a>
          <a href="#results">Your two results</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="lp-top-actions">
          <Link to="/login" className="lp-top-login">
            Log in
          </Link>
          <LinkButton to="/login" variant="primary" size="sm">
            Start practising
          </LinkButton>
        </div>
      </header>

      <section className="lp-hero" aria-labelledby="lp-title">
        <div>
          <h1 id="lp-title">Speak your answer. See every mark.</h1>
          <p className="lp-lede">
            {INTERVIEW_CALL
              ? 'Technical and resume interview practice for MUN engineering students.'
              : 'Technical interview practice for MUN engineering students.'}
          </p>
          <div className="lp-actions">
            <LinkButton to="/login" variant="primary">
              Start practising
            </LinkButton>
            <a href="#how" className="lp-secondary">
              See how it works
            </a>
          </div>
          <p className="lp-micro">Log in with your @mun.ca email. Uses your microphone.</p>
          <ul className="lp-tags" aria-label="Topics">
            {TRACKS.map((t) => (
              <li key={t}>{TRACK_LABELS[t]}</li>
            ))}
            {INTERVIEW_CALL && <li>Resume interview</li>}
          </ul>
        </div>

        <div className="lp-stage" aria-hidden="true">
          <RobotScene />
        </div>
      </section>


      <section
        id="how"
        ref={howRef}
        className={`lp-section lp-reveal${howIn ? ' is-in' : ''}`}
        aria-labelledby="how-h"
      >
        <header className="lp-head">
          <h2 id="how-h">How it works</h2>
          <p>Four steps. Each answer is marked in under a minute.</p>
        </header>
        <ol className="lp-flow">
          {STEPS.map((s) => (
            <li key={s.label}>
              <svg viewBox="0 0 42 42" aria-hidden="true">
                {s.icon}
              </svg>
              <span className="lp-step-text">
                <strong>{s.label}</strong>
                <small>{s.desc}</small>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section id="results" ref={twoRef} className={`lp-two lp-reveal${twoIn ? ' is-in' : ''}`} aria-labelledby="two-h">
        <header className="lp-head">
          <h2 id="two-h">Nerves don't cost marks.</h2>
          <p>
            Every answer gets two separate results, so a nervous delivery never lowers your
            technical score.
          </p>
        </header>
        <div className="lp-split">
          <div className="lp-panel lp-content">
            <h3>What you said</h3>
            <ul className="lp-mini">
              <li className="full">
                <MarginMark result="full" />
                LIFO explained
              </li>
              <li className="full">
                <MarginMark result="full" />
                FIFO explained
              </li>
              <li className="partial">
                <MarginMark result="partial" />
                Use case for each
              </li>
            </ul>
            <p className="lp-tag-line">Scored</p>
          </div>
          <div className="lp-panel lp-delivery">
            <h3>How you said it</h3>
            <div className="lp-pace" aria-hidden="true">
              {WAVE.map((h, i) => (
                <span key={i} style={{ ['--h' as string]: h, ['--i' as string]: i }} />
              ))}
            </div>
            <ul className="lp-chips">
              <li>138 wpm</li>
              <li>2 fillers</li>
              <li>1 long pause</li>
            </ul>
            <p className="lp-tag-line">Not scored</p>
          </div>
        </div>
      </section>

      <section
        id="features"
        ref={featRef}
        className={`lp-features lp-reveal${featIn ? ' is-in' : ''}`}
        aria-labelledby="feat-h"
      >
        <header className="lp-head">
          <h2 id="feat-h">What you get</h2>
          <p>
            {INTERVIEW_CALL
              ? 'Everything you need to practise an interview out loud.'
              : 'Everything you need to practise a technical answer out loud.'}
          </p>
        </header>
        <ul>
          {(INTERVIEW_CALL ? CALL_FEATURES : FEATURES).map((f, i) => (
            <li key={f.title} className={`lp-feat-${i + 1}`}>
              <svg viewBox="0 0 42 42" aria-hidden="true">
                {f.icon}
              </svg>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="privacy" ref={factsRef} className={`lp-reveal${factsIn ? ' is-in' : ''}`} aria-label="Why you can trust it">
        <ul className="lp-facts">
          {[
            'Rubrics written and locked by people',
            'Recordings deleted after transcription',
            'Checked against blind human grading',
          ].map((f) => (
            <li key={f} className="full">
              <MarginMark result="full" />
              {f}
            </li>
          ))}
        </ul>
      </section>

      <section id="faq" className="lp-faq" aria-labelledby="faq-h">
        <header className="lp-head">
          <h2 id="faq-h">Before you start</h2>
          <p>
            Short answers to what students usually ask. The full details are in the consent form you
            see before your first question.
          </p>
        </header>
        <div className="lp-faq-list">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="lp-team" aria-labelledby="team-h">
        <div className="lp-team-intro">
          <h2 id="team-h">Made by three students</h2>
          <p>
            ClearTech is our ENGI 9837 capstone project at Memorial University of Newfoundland, Fall
            2026.
          </p>
          <p className="lp-team-note">A student project, not an official university service.</p>
        </div>
        <ul>
          {TEAM.map((m) => (
            <li key={m.name} className={m.role === 'Supervisor' ? 'is-supervisor' : undefined}>
              {m.photo ? (
                <img className="lp-avatar" src={m.photo} alt="" width={96} height={96} />
              ) : (
                <span className="lp-avatar" aria-hidden="true">
                  {m.initials}
                </span>
              )}
              <div>
                <strong>{m.name}</strong>
                <span className="lp-role">{m.role}</span>
                <p>{m.focus}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="lp-end" aria-labelledby="end-h">
        <svg className="lp-end-ring" viewBox="0 0 200 120" aria-hidden="true">
          <path pathLength={1} d="M12 64 C 14 22, 92 8, 150 18 C 196 26, 198 92, 132 108 C 76 120, 8 106, 12 64 Z" />
        </svg>
        <h2 id="end-h">Ready for a practice round?</h2>
        <p>Pick a topic, answer out loud, and see exactly where every mark came from.</p>
        <LinkButton to="/login" variant="primary">
          Log in with your MUN email
        </LinkButton>
        <small>Free for MUN engineering students. No setup, just a microphone.</small>
      </section>
    </div>
  );
}
