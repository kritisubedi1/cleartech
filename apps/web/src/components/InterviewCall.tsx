import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INTERVIEWER_STYLES, type InterviewerStyle, type SessionResponse } from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { mmss } from '../lib/answer-progress.ts';
import { clipFor } from '../lib/interviewer-clips.ts';
import { INTERVIEWERS, STYLE_LABELS, type Interviewer } from '../lib/interviewers.ts';
import { speak, warmUpVoices } from '../lib/speech.ts';
import { useRecorder } from '../lib/useRecorder.ts';
import {
  CameraIcon,
  CaptionsIcon,
  ClockIcon,
  PhoneEndIcon,
  SkipIcon,
  SpeakerIcon,
} from './icons.tsx';
import { MarkerBot } from './MarkerBot.tsx';
import { MicHelp } from './MicHelp.tsx';
import { QuestionRecorder, type SavedAnswer } from './QuestionRecorder.tsx';
import { Alert, Button, Card, Checkbox, LinkButton } from './ui/index.ts';

// What the interviewer says between questions. Kept short so it feels like a person, not a script.
const LINES = {
  intro: (name: string, n: number) =>
    `Hi, I'm ${name}, your AI interviewer for today. We'll go through ${n === 1 ? 'one question' : `${n} questions`}. Take your time, and feel free to think out loud. Let's begin.`,
  sample: (name: string) => `Hi, I'm ${name}. I'll be your interviewer today.`,
  question: (i: number, prompt: string) =>
    `${i === 0 ? 'First question.' : 'Next question.'} ${prompt}`,
  thanks: 'Thanks. Give me a moment to look at that.',
  followUp: (q: string) => `One follow-up. ${q}`,
  thinking: 'Okay, let me think about that.',
  moveOn: "Thanks. Let's move on.",
  skipped: "No problem. Let's move on.",
  outro:
    "That's the end of the interview. Thanks for your time, and nice work today. Your results are ready.",
};

type Phase =
  | { kind: 'lobby' }
  | { kind: 'intro' }
  | { kind: 'ask'; i: number }
  | { kind: 'answer'; i: number }
  | { kind: 'followup-ask'; i: number; answerId: string; question: string }
  | { kind: 'followup-answer'; i: number; answerId: string; question: string }
  | { kind: 'followup-wait'; i: number; question: string }
  | { kind: 'react'; i: number; text: string }
  | { kind: 'outro' }
  | { kind: 'done' };

interface Line {
  key: number;
  text: string;
  clip: string | null;
}

export function InterviewCall({
  sessionId,
  session,
  saved,
  onUnsavedChange,
}: {
  sessionId: string;
  session: SessionResponse;
  saved: Map<string, SavedAnswer>;
  onUnsavedChange: (questionId: string, unsaved: boolean) => void;
}) {
  const questions = session.questions;
  // after a refresh, carry on from the first question that isn't finished yet
  const first = useMemo(() => {
    const i = questions.findIndex((q) => saved.get(q.id)?.status !== 'COMPLETE');
    return i === -1 ? questions.length : i;
  }, [questions, saved]);
  const left = questions.length - first;

  // the student's choices in the lobby
  const [who, setWho] = useState<Interviewer>(INTERVIEWERS[0]);
  const [style, setStyle] = useState<InterviewerStyle>('friendly');
  const [askFollowUps, setAskFollowUps] = useState(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [muted, setMuted] = useState(false);

  const [phase, setPhaseState] = useState<Phase>({ kind: 'lobby' });
  const phaseRef = useRef(phase);
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  // the latest choices, for callbacks that outlive a render
  const choices = useRef({ style, askFollowUps });
  useEffect(() => {
    choices.current = { style, askFollowUps };
  }, [style, askFollowUps]);

  const [line, setLine] = useState<Line | null>(null);
  const afterLine = useRef<(() => void) | null>(null);
  const lineKey = useRef(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => warmUpVoices(), []);
  useEffect(() => {
    if (!startedAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  /** The interviewer says something, then (optionally) the call moves on. */
  const say = useCallback((text: string, clip: string | null, then?: () => void) => {
    afterLine.current = then ?? null;
    setLine({ key: ++lineKey.current, text, clip });
  }, []);

  const lineDone = useCallback(() => {
    const next = afterLine.current;
    afterLine.current = null;
    setLine(null);
    next?.();
  }, []);

  /** The student wants to talk now: stop the interviewer without running what came next. */
  const interrupt = useCallback(() => {
    afterLine.current = null;
    setLine(null);
  }, []);

  const followUpUnsaved = useCallback(
    (u: boolean) => onUnsavedChange('follow-up', u),
    [onUnsavedChange],
  );

  const ask = useCallback(
    (i: number) => {
      if (i >= questions.length) {
        setPhase({ kind: 'outro' });
        say(LINES.outro, clipFor('outro'), () => setPhase({ kind: 'done' }));
        return;
      }
      const q = questions[i];
      setPhase({ kind: 'ask', i });
      say(LINES.question(i, q.prompt), clipFor(q.slug), () => {
        if (phaseRef.current.kind === 'ask') setPhase({ kind: 'answer', i });
      });
    },
    [questions, say, setPhase],
  );

  function join() {
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase({ kind: 'intro' });
    say(LINES.intro(who.name, left), clipFor('intro'), () => ask(first));
  }

  const onSubmitted = useCallback(() => say(LINES.thanks, null), [say]);

  // the main answer is graded. now one follow-up, just for practice
  const onComplete = useCallback(
    (answerId: string) => {
      const p = phaseRef.current;
      if (p.kind !== 'answer') return;
      const i = p.i;
      if (!choices.current.askFollowUps) {
        say(LINES.moveOn, null, () => ask(i + 1));
        return;
      }
      api.followUp(answerId, choices.current.style).then(
        ({ question }) => {
          if (phaseRef.current.kind !== 'answer' || phaseRef.current.i !== i) return;
          setPhase({ kind: 'followup-ask', i, answerId, question });
          say(LINES.followUp(question), null, () => {
            if (phaseRef.current.kind === 'followup-ask')
              setPhase({ kind: 'followup-answer', i, answerId, question });
          });
        },
        // no follow-up today (switched off or the AI is busy), so just carry on
        () => say(LINES.moveOn, null, () => ask(i + 1)),
      );
    },
    [ask, say, setPhase],
  );

  async function sendReply(answerId: string, question: string, i: number, audio: Blob) {
    setPhase({ kind: 'followup-wait', i, question });
    say(LINES.thinking, null);
    try {
      const r = await api.followUpReply(answerId, question, choices.current.style, audio);
      setPhase({ kind: 'react', i, text: r.reaction });
      say(`${r.reaction} Let's move on.`, null, () => ask(i + 1));
    } catch {
      say(LINES.moveOn, null, () => ask(i + 1));
    }
  }

  function skipFollowUp(i: number) {
    setPhase({ kind: 'react', i, text: '' });
    say(LINES.skipped, null, () => ask(i + 1));
  }

  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const current = 'i' in phase ? phase.i : null;
  const inCall = phase.kind !== 'lobby';

  return (
    <section className="call" aria-label="Interview call">
      <header className="call-bar">
        <span className={inCall ? 'call-live is-on' : 'call-live'} aria-hidden="true" />
        <strong>Interview with {who.name}</strong>
        <span className="call-tag">AI interviewer</span>
        {startedAt && (
          <span className="call-timer" role="timer" aria-label={`Call time ${mmss(elapsed)}`}>
            <ClockIcon />
            {mmss(elapsed)}
          </span>
        )}
      </header>

      {phase.kind === 'lobby' ? (
        <Lobby
          left={left}
          who={who}
          setWho={setWho}
          style={style}
          setStyle={setStyle}
          askFollowUps={askFollowUps}
          setAskFollowUps={setAskFollowUps}
          cameraOn={cameraOn}
          setCameraOn={setCameraOn}
          onJoin={join}
        />
      ) : (
        <>
          <div className="call-tiles">
            <InterviewerTile
              who={who}
              line={line}
              muted={muted}
              captions={captions}
              onDone={lineDone}
            />
            <SelfTile on={cameraOn} />
          </div>

          <div className="call-dock" role="toolbar" aria-label="Call controls">
            <DockButton
              label={muted ? 'Unmute' : 'Mute'}
              pressed={muted}
              onClick={() => setMuted((m) => !m)}
            >
              <SpeakerIcon off={muted} />
            </DockButton>
            <DockButton label="Captions" pressed={captions} onClick={() => setCaptions((c) => !c)}>
              <CaptionsIcon />
            </DockButton>
            {phase.kind !== 'done' ? (
              <LinkButton
                className="dock-end"
                variant="danger"
                to={`/session/${sessionId}/summary`}
                aria-label="End call"
              >
                <PhoneEndIcon />
                <span>End call</span>
              </LinkButton>
            ) : (
              <span className="dock-end-spacer" />
            )}
            <DockButton
              label={cameraOn ? 'Stop camera' : 'Start camera'}
              pressed={cameraOn}
              onClick={() => setCameraOn((c) => !c)}
            >
              <CameraIcon off={!cameraOn} />
            </DockButton>
            <DockButton label="Skip" disabled={!line} onClick={lineDone}>
              <SkipIcon />
            </DockButton>
          </div>

          <div className="call-panel">
            {current !== null && current < questions.length && phase.kind !== 'answer' && (
              <p className="call-progress">
                Question {current + 1} of {questions.length}
              </p>
            )}

            {phase.kind === 'intro' && <p className="muted">{who.name} is saying hello...</p>}

            {phase.kind === 'ask' && (
              <Card className="call-question">
                <h2>{questions[phase.i].title}</h2>
                <p className="prompt">{questions[phase.i].prompt}</p>
                <Button
                  variant="primary"
                  onClick={() => {
                    interrupt();
                    setPhase({ kind: 'answer', i: phase.i });
                  }}
                >
                  I'm ready to answer
                </Button>
              </Card>
            )}

            {phase.kind === 'answer' && (
              <QuestionRecorder
                key={questions[phase.i].id}
                sessionId={sessionId}
                q={questions[phase.i]}
                index={phase.i}
                total={questions.length}
                saved={saved.get(questions[phase.i].id)}
                onUnsavedChange={onUnsavedChange}
                onSubmitted={onSubmitted}
                onComplete={onComplete}
                inCall
              />
            )}

            {(phase.kind === 'followup-ask' || phase.kind === 'followup-answer') && (
              <Card className="call-followup">
                <p className="call-label">Follow-up, just for practice</p>
                <h2>{phase.question}</h2>
                {phase.kind === 'followup-answer' ? (
                  <FollowUpRecorder
                    onSend={(audio) => sendReply(phase.answerId, phase.question, phase.i, audio)}
                    onSkip={() => skipFollowUp(phase.i)}
                    onUnsavedChange={followUpUnsaved}
                  />
                ) : (
                  <Button
                    onClick={() => {
                      interrupt();
                      setPhase({ ...phase, kind: 'followup-answer' });
                    }}
                  >
                    I'm ready to answer
                  </Button>
                )}
              </Card>
            )}

            {phase.kind === 'followup-wait' && (
              <p className="muted">{who.name} is listening back...</p>
            )}

            {phase.kind === 'react' && phase.text && (
              <Card className="call-followup">
                <p className="call-label">{who.name}</p>
                <p>{phase.text}</p>
              </Card>
            )}

            {phase.kind === 'done' && (
              <Card className="call-lobby">
                <h2>Interview finished</h2>
                <p>See your scores for every answer, with tips and a model answer for each one.</p>
                <LinkButton variant="primary" to={`/session/${sessionId}/summary`}>
                  See your results
                </LinkButton>
              </Card>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Before the call: who interviews you, how strict they are, and camera and follow-ups. */
function Lobby({
  left,
  who,
  setWho,
  style,
  setStyle,
  askFollowUps,
  setAskFollowUps,
  cameraOn,
  setCameraOn,
  onJoin,
}: {
  left: number;
  who: Interviewer;
  setWho: (i: Interviewer) => void;
  style: InterviewerStyle;
  setStyle: (s: InterviewerStyle) => void;
  askFollowUps: boolean;
  setAskFollowUps: (v: boolean) => void;
  cameraOn: boolean;
  setCameraOn: (v: boolean) => void;
  onJoin: () => void;
}) {
  const stopSample = useRef<(() => void) | null>(null);
  useEffect(() => () => stopSample.current?.(), []);

  function hear(i: Interviewer) {
    stopSample.current?.();
    stopSample.current = speak(LINES.sample(i.name), {
      muted: false,
      voices: i.voices,
      onEnd: () => undefined,
    });
  }

  return (
    <div className="call-lobby-wrap">
      <Card className="call-lobby">
        <h2>Set up your interview</h2>
        <p>
          {who.name}, an AI interviewer, will ask you {left} question{left === 1 ? '' : 's'} out
          loud.
          {askFollowUps ? ' After each answer, there is one short follow-up.' : ''}
        </p>

        <fieldset className="call-choice">
          <legend>Interviewer</legend>
          <div className="call-people">
            {INTERVIEWERS.map((i) => (
              <label key={i.id} className={i.id === who.id ? 'call-person is-on' : 'call-person'}>
                <input
                  type="radio"
                  name="interviewer"
                  value={i.id}
                  checked={i.id === who.id}
                  onChange={() => setWho(i)}
                />
                <span className="call-person-face" aria-hidden="true">
                  {i.name[0]}
                </span>
                <span className="call-person-name">{i.name}</span>
                <button
                  type="button"
                  className="call-hear"
                  onClick={(e) => {
                    e.preventDefault();
                    hear(i);
                  }}
                  aria-label={`Hear ${i.name}'s voice`}
                >
                  <SpeakerIcon />
                </button>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="call-choice">
          <legend>Style</legend>
          <div className="call-styles">
            {INTERVIEWER_STYLES.map((s) => (
              <label key={s} className={s === style ? 'call-style is-on' : 'call-style'}>
                <input
                  type="radio"
                  name="style"
                  value={s}
                  checked={s === style}
                  onChange={() => setStyle(s)}
                />
                <strong>{STYLE_LABELS[s].label}</strong>
                <span>{STYLE_LABELS[s].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="call-toggles">
          <Checkbox
            label="Ask me a follow-up after each answer"
            checked={askFollowUps}
            onChange={(e) => setAskFollowUps(e.target.checked)}
          />
          <Checkbox
            label="Show my camera (it is never recorded)"
            checked={cameraOn}
            onChange={(e) => setCameraOn(e.target.checked)}
          />
        </div>

        <ul className="call-notes">
          <li>Your main answers are scored the same way as always.</li>
          <li>The follow-ups are only for practice. They are not saved or scored.</li>
          <li>The interviewer is an AI, not a real person. The voice comes from your browser.</li>
        </ul>
        <Button variant="primary" onClick={onJoin}>
          Join the interview
        </Button>
      </Card>
    </div>
  );
}

function DockButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={pressed ? 'dock-btn is-on' : 'dock-btn'}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="dock-icon">{children}</span>
      <span className="dock-label">{label}</span>
    </button>
  );
}

/** The interviewer: a recorded video if we have one for this line, otherwise the robot. */
function InterviewerTile({
  who,
  line,
  muted,
  captions,
  onDone,
}: {
  who: Interviewer;
  line: Line | null;
  muted: boolean;
  captions: boolean;
  onDone: () => void;
}) {
  const [clipFailed, setClipFailed] = useState<number | null>(null);
  const clip = line && line.clip && clipFailed !== line.key ? line.clip : null;
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!line || clip) return;
    return speak(line.text, { muted, voices: who.voices, onEnd: () => done.current() });
    // muted and the voice only apply from the next line, so they aren't dependencies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line?.key, clip]);

  return (
    <div className={line ? 'call-tile is-speaking' : 'call-tile'}>
      {line && clip ? (
        <video
          key={line.key}
          className="call-video"
          src={clip}
          autoPlay
          playsInline
          muted={muted}
          onEnded={() => done.current()}
          onError={() => setClipFailed(line.key)}
          aria-hidden="true"
        />
      ) : (
        <div className="call-avatar">
          <span className="call-ring" aria-hidden="true" />
          <MarkerBot />
        </div>
      )}
      <span className="call-name">{who.name} · AI interviewer</span>
      <p className={captions ? 'call-caption' : 'call-caption sr-only'} aria-live="polite">
        {line?.text ?? ''}
      </p>
    </div>
  );
}

/** The student's own camera, like a video call. Never recorded or sent anywhere. */
function SelfTile({ on }: { on: boolean }) {
  const [problem, setProblem] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        setProblem(null);
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => setProblem("We couldn't open your camera. You can still answer without it."));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on]);

  return (
    <div className="call-tile call-self">
      {on && !problem ? (
        <video ref={video} autoPlay muted playsInline aria-label="Your camera" />
      ) : (
        <div className="call-self-off">
          <span className="call-self-face" aria-hidden="true">
            You
          </span>
          <span>{problem ?? 'Camera off'}</span>
        </div>
      )}
      <span className="call-name">You</span>
      {on && !problem && <span className="call-private">Not recorded</span>}
    </div>
  );
}

/** A short spoken reply to the follow-up. Up to 90 seconds. */
function FollowUpRecorder({
  onSend,
  onSkip,
  onUnsavedChange,
}: {
  onSend: (audio: Blob) => void;
  onSkip: () => void;
  onUnsavedChange: (unsaved: boolean) => void;
}) {
  const rec = useRecorder(90);
  const recording = rec.state === 'recording';
  const unsaved = recording || rec.blob !== null;
  useEffect(() => onUnsavedChange(unsaved), [unsaved, onUnsavedChange]);
  useEffect(() => () => onUnsavedChange(false), [onUnsavedChange]);

  return (
    <div className="recorder">
      {recording ? (
        <>
          <Button variant="danger" onClick={rec.stop}>
            Stop
          </Button>
          <span className="rec-status">
            <span className="rec-dot" aria-hidden="true" />
            Recording · {mmss(90 - rec.elapsed)} left
          </span>
        </>
      ) : (
        <Button variant={rec.blob ? 'secondary' : 'primary'} onClick={rec.start}>
          {rec.blob ? 'Record again' : 'Answer the follow-up'}
        </Button>
      )}
      {rec.blob && !recording && (
        <Button
          variant="primary"
          onClick={() => {
            const blob = rec.blob!;
            rec.reset();
            onSend(blob);
          }}
        >
          Send reply
        </Button>
      )}
      {!recording && <Button onClick={onSkip}>Skip follow-up</Button>}
      {rec.problem && <MicHelp problem={rec.problem} />}
      {rec.timedOut && (
        <Alert tone="info">Time's up for this reply. Send it or record again.</Alert>
      )}
    </div>
  );
}
