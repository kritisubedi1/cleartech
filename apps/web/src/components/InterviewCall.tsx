import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  INTERVIEWER_STYLES,
  RESUME_MAX_FOLLOW_UPS,
  type InterviewerStyle,
  type ReplyDelivery,
  type ResumeFeedbackResponse,
  type ResumeTurn,
  type SessionResponse,
} from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { mmss } from '../lib/answer-progress.ts';
import { clipFor } from '../lib/interviewer-clips.ts';
import { INTERVIEWERS, STYLE_LABELS, type Interviewer } from '../lib/interviewers.ts';
import { readResume, ResumeReadError } from '../lib/resume.ts';
import { ResumeFeedback } from './ResumeFeedback.tsx';
import { speak, warmUpVoices } from '../lib/speech.ts';
import { useRecorder } from '../lib/useRecorder.ts';
import { useCamera, useSelfRecording, type CallScene } from '../lib/useSelfVideo.ts';
import {
  CameraIcon,
  CaptionsIcon,
  ClockIcon,
  DownloadIcon,
  ListIcon,
  MicIcon,
  PhoneEndIcon,
  RecordIcon,
  SkipIcon,
  FullscreenIcon,
  SpeakerIcon,
} from './icons.tsx';
import { InterviewerFace } from './InterviewerFace.tsx';
import { MicHelp } from './MicHelp.tsx';
import { QuestionRecorder, type SavedAnswer } from './QuestionRecorder.tsx';
import { Alert, Button, Card, LinkButton } from './ui/index.ts';

// What the interviewer says between questions. Kept short so it feels like a person, not a script.
const LINES = {
  intro: (name: string, n: number) =>
    `Hi, I'm ${name}, your AI interviewer for today. We'll go through ${n === 1 ? 'one question' : `${n} questions`}. Take your time, and feel free to think out loud. Let's begin.`,
  introResume: (name: string, student: string) =>
    `Hi${student ? ` ${student}` : ''}, I'm ${name}, your AI interviewer for today. I've read your resume, and I'd like to hear about your experience. Take your time, and answer as you would in a real interview. Let's begin.`,
  sample: (name: string) => `Hi, I'm ${name}. I'll be your interviewer today.`,
  question: (i: number, prompt: string) =>
    `${i === 0 ? 'First question.' : 'Next question.'} ${prompt}`,
  thanks: 'Thanks. Give me a moment to look at that.',
  followUp: (q: string) => `One follow-up. ${q}`,
  moveOn: "Thanks. Let's move on.",
  skipped: "No problem. Let's move on.",
  resumeFirst: (q: string) => `First question. ${q}`,
  resumeNext: (q: string) => `Next question. ${q}`,
  resumeFailed:
    "I'm sorry, I couldn't read your resume just now, so we'll stop the resume part here.",
  outro:
    "That's the end of the interview. Thanks for your time, and nice work today. Your results are ready.",
  outroResume: (student: string) =>
    `That's the end of the interview. Thanks for your time${student ? `, ${student}` : ''}, and nice work today.`,
};

// how the student wants to practise: voice only, on camera, or on camera and recorded for them
type Phase =
  | { kind: 'lobby' }
  | { kind: 'intro' }
  | { kind: 'ask'; i: number }
  | { kind: 'answer'; i: number }
  | { kind: 'followup-ask'; i: number; answerId: string; question: string }
  | { kind: 'followup-answer'; i: number; answerId: string; question: string }
  | { kind: 'followup-wait'; i: number; question: string }
  | { kind: 'react'; i: number; text: string }
  // resume interview
  | { kind: 'resume-load' }
  | { kind: 'resume-ask'; r: number; depth: number; question: string }
  | { kind: 'resume-answer'; r: number; depth: number; question: string }
  | { kind: 'resume-wait'; r: number; question: string }
  | { kind: 'resume-react'; r: number; text: string }
  | { kind: 'outro' }
  | { kind: 'done' };

/** Questions and replies for one resume item, sent for the feedback. */
interface ResumeItem {
  turns: (ResumeTurn & { delivery?: ReplyDelivery })[];
}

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
  resumeOnly = false,
  onResumeFeedback,
}: {
  /** topic session (not used in the resume interview) */
  sessionId?: string;
  session?: SessionResponse;
  saved?: Map<string, SavedAnswer>;
  onUnsavedChange: (questionId: string, unsaved: boolean) => void;
  /** resume interview instead of a topic */
  resumeOnly?: boolean;
  /** called once the feedback is back */
  onResumeFeedback?: (feedback: ResumeFeedbackResponse, answered: number) => void;
}) {
  const questions = useMemo(() => session?.questions ?? [], [session]);
  // after a refresh, carry on from the first question that isn't finished yet
  const first = useMemo(() => {
    const i = questions.findIndex((q) => saved?.get(q.id)?.status !== 'COMPLETE');
    return i === -1 ? questions.length : i;
  }, [questions, saved]);
  const left = questions.length - first;

  // the student's choices in the lobby
  const [who, setWho] = useState<Interviewer>(INTERVIEWERS[0]);
  const [style, setStyle] = useState<InterviewerStyle>('friendly');
  // off unless the student asks for them: a surprise extra question felt like a bug in testing
  const [askFollowUps, setAskFollowUps] = useState(false);
  // cleaned resume text, only kept in memory
  const [resume, setResume] = useState<{ name: string; text: string } | null>(null);
  // the name the interviewer uses. Never sent anywhere
  const [callName, setCallName] = useState('');
  const resumeItems = useRef<ResumeItem[]>([]);
  const [feedback, setFeedback] = useState<ResumeFeedbackResponse | 'loading' | 'failed' | null>(
    null,
  );
  const resumeAsk = useRef<Promise<string[]> | null>(null);
  const [resumeQuestions, setResumeQuestions] = useState<string[]>([]);
  const resumeList = useRef<string[]>([]);
  // conversation so far on this item, so follow-ups make sense
  const resumeTurns = useRef<ResumeTurn[]>([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [recordMe, setRecordMe] = useState(false);
  const camera = useCamera(cameraOn);
  // what the recording shows
  const scene = useRef<CallScene>({ interviewer: null, talking: null, name: '', caption: '' });
  const selfRec = useSelfRecording(camera.stream, scene);
  const stopSelfRec = selfRec.stop;
  // the student asked to leave while a video of them was recording or waiting to be downloaded
  const [leaving, setLeaving] = useState(false);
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

  // queue lines so a new one never cuts off the current one
  const queue = useRef<{ text: string; clip: string | null; then: (() => void) | null }[]>([]);
  const speaking = useRef(false);

  const playNext = useCallback(() => {
    const next = queue.current.shift();
    if (!next) {
      speaking.current = false;
      setLine(null);
      return;
    }
    speaking.current = true;
    afterLine.current = next.then;
    setLine({ key: ++lineKey.current, text: next.text, clip: next.clip });
  }, []);

  /** The interviewer says something, then (optionally) the call moves on. */
  const say = useCallback(
    (text: string, clip: string | null, then?: () => void) => {
      queue.current.push({ text, clip, then: then ?? null });
      if (!speaking.current) playNext();
    },
    [playNext],
  );

  const lineDone = useCallback(() => {
    const next = afterLine.current;
    afterLine.current = null;
    speaking.current = false;
    next?.();
    if (!speaking.current) playNext();
  }, [playNext]);

  /** The student wants to talk now: stop the interviewer without running what came next. */
  const interrupt = useCallback(() => {
    queue.current = [];
    afterLine.current = null;
    speaking.current = false;
    setLine(null);
  }, []);

  const followUpUnsaved = useCallback(
    (u: boolean) => onUnsavedChange('follow-up', u),
    [onUnsavedChange],
  );

  const leaveTo = resumeOnly ? '/' : `/session/${sessionId}/summary`;

  // ask for the feedback while the interviewer says goodbye
  const askFeedback = useCallback(() => {
    const items = resumeItems.current.filter((i) => i.turns.length);
    if (!resume || !items.length) return setFeedback(null);
    setFeedback('loading');
    const answered = items.filter((i) => i.turns.some((t) => t.reply.trim())).length;
    api.resumeFeedback({ resumeText: resume.text, style: choices.current.style, items }).then(
      (fb) => {
        setFeedback(fb);
        onResumeFeedback?.(fb, answered);
      },
      () => setFeedback('failed'),
    );
  }, [onResumeFeedback, resume]);

  const outro = useCallback(() => {
    if (resumeOnly) askFeedback();
    setPhase({ kind: 'outro' });
    say(
      resumeOnly ? LINES.outroResume(callName.trim()) : LINES.outro,
      resumeOnly ? null : clipFor('outro'),
      () => setPhase({ kind: 'done' }),
    );
    stopSelfRec();
  }, [askFeedback, callName, resumeOnly, say, setPhase, stopSelfRec]);

  /** Opening question for resume item r. */
  const askResume = useCallback(
    (r: number) => {
      const question = resumeList.current[r];
      if (!question) return outro();
      resumeTurns.current = [];
      resumeItems.current[r] = { turns: [] };
      setPhase({ kind: 'resume-ask', r, depth: 0, question });
      const line = r > 0 ? LINES.resumeNext(question) : LINES.resumeFirst(question);
      say(line, null, () => {
        if (phaseRef.current.kind === 'resume-ask')
          setPhase({ kind: 'resume-answer', r, depth: 0, question });
      });
    },
    [outro, say, setPhase],
  );

  /** Start the resume questions. */
  const startResume = useCallback(() => {
    const pending = resumeAsk.current;
    resumeAsk.current = null;
    if (!pending) return outro();
    // requested at the start, so usually ready
    setPhase({ kind: 'resume-load' });
    void pending.then((qs) => {
      resumeList.current = qs;
      setResumeQuestions(qs);
      if (qs.length) askResume(0);
      else say(LINES.resumeFailed, null, outro);
    });
  }, [askResume, outro, say, setPhase]);

  const ask = useCallback(
    (i: number) => {
      if (i >= questions.length) return outro();
      const q = questions[i];
      setPhase({ kind: 'ask', i });
      say(LINES.question(i, q.prompt), clipFor(q.slug), () => {
        if (phaseRef.current.kind === 'ask') setPhase({ kind: 'answer', i });
      });
    },
    [outro, questions, say, setPhase],
  );

  // "record myself" was ticked in the lobby: start as soon as the camera is ready
  const wantsRecording = useRef(false);
  const startSelfRec = selfRec.start;
  useEffect(() => {
    if (wantsRecording.current && camera.stream) {
      wantsRecording.current = false;
      void startSelfRec();
    }
  }, [camera.stream, startSelfRec]);

  function join() {
    if (cameraOn && recordMe) {
      // the camera is usually on already from the lobby; if not, start once it is
      if (camera.stream) void startSelfRec();
      else wantsRecording.current = true;
    }
    // ask for the resume questions now so they're ready in time
    resumeAsk.current =
      resume && resumeOnly
        ? api.resumeQuestions(resume.text, undefined, style).then(
            (r) => r.questions,
            () => [],
          )
        : null;
    setStartedAt(Date.now());
    setNow(Date.now());
    setPhase({ kind: 'intro' });
    if (resumeOnly) say(LINES.introResume(who.name, callName.trim()), null, startResume);
    else say(LINES.intro(who.name, left), clipFor('intro'), () => ask(first));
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

  async function sendResumeReply(r: number, depth: number, question: string, audio: Blob) {
    setPhase({ kind: 'resume-wait', r, question });
    try {
      const res = await api.resumeReply(
        {
          question,
          resumeText: resume?.text ?? '',
          turns: resumeTurns.current,
          canFollowUp: depth < RESUME_MAX_FOLLOW_UPS,
          style: choices.current.style,
        },
        audio,
      );
      resumeTurns.current = [...resumeTurns.current, { question, reply: res.transcript }];
      resumeItems.current[r]?.turns.push({
        question,
        reply: res.transcript,
        delivery: res.delivery,
      });
      if (res.followUp) {
        const followUp = res.followUp;
        setPhase({ kind: 'resume-ask', r, depth: depth + 1, question: followUp });
        say(`${res.reaction} ${followUp}`, null, () => {
          if (phaseRef.current.kind === 'resume-ask')
            setPhase({ kind: 'resume-answer', r, depth: depth + 1, question: followUp });
        });
      } else {
        setPhase({ kind: 'resume-react', r, text: res.reaction });
        say(res.reaction, null, () => askResume(r + 1));
      }
    } catch {
      say(LINES.moveOn, null, () => askResume(r + 1));
    }
  }

  function skipResume(r: number, question: string) {
    // keep skipped questions so the feedback shows them
    const item = resumeItems.current[r];
    if (item && !item.turns.length) item.turns.push({ question, reply: '' });
    setPhase({ kind: 'resume-react', r, text: '' });
    say(LINES.skipped, null, () => askResume(r + 1));
  }

  /** End call in the resume interview: show the feedback right away. */
  function endNow() {
    interrupt();
    stopSelfRec();
    setLeaving(false);
    askFeedback();
    setPhase({ kind: 'done' });
  }

  // keep the recording in sync with the call
  useEffect(() => {
    scene.current.name = who.name;
    scene.current.caption = line?.text ?? '';
  }, [who.name, line]);
  const callRef = useRef<HTMLElement>(null);
  const inCallNow = phase.kind !== 'lobby';
  useEffect(() => {
    if (!inCallNow) return;
    // take two pictures of the interviewer (smiling and talking) for the recording
    const svg = callRef.current?.querySelector('.call-tiles .iv-face');
    if (!svg) return;
    const urls: string[] = [];
    const picture = (drop: string, set: (img: HTMLImageElement) => void) => {
      const copy = svg.cloneNode(true) as SVGElement;
      copy.querySelectorAll(drop).forEach((n) => n.remove());
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }),
      );
      urls.push(url);
      const img = new Image();
      img.onload = () => set(img);
      img.src = url;
    };
    picture('.iv-talk', (img) => (scene.current.interviewer = img));
    picture('.iv-smile', (img) => (scene.current.talking = img));
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [inCallNow, who]);

  // full screen. Exits when the call ends so the results show
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === callRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const ended = phase.kind === 'done' || leaving;
  useEffect(() => {
    if (ended && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, [ended]);

  // the feedback sits under the call, so bring it into view when the call ends
  function showResults() {
    const card = callRef.current?.querySelector('.call-done');
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    card?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  const isDone = phase.kind === 'done';
  useEffect(() => {
    if (!isDone) return;
    // wait a moment for full screen to close first
    const t = window.setTimeout(showResults, 300);
    return () => window.clearTimeout(t);
  }, [isDone]);
  const canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled;
  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void callRef.current?.requestFullscreen().catch(() => undefined);
  }

  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const inCall = phase.kind !== 'lobby';

  return (
    <section className="call" aria-label="Interview call" ref={callRef}>
      <header className="call-bar">
        <span className={inCall ? 'call-live is-on' : 'call-live'} aria-hidden="true" />
        <strong>Interview with {who.name}</strong>
        <span className="call-tag">AI interviewer</span>
        {selfRec.recording && (
          <span className="call-rec">
            <span className="rec-dot" aria-hidden="true" />
            Recording you, on this device only
          </span>
        )}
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
          resumeOnly={resumeOnly}
          resume={resume}
          setResume={setResume}
          callName={callName}
          setCallName={setCallName}
          cameraOn={cameraOn}
          setCameraOn={setCameraOn}
          recordMe={recordMe}
          setRecordMe={(v) => {
            setRecordMe(v);
            // a video of you needs the camera
            if (v) setCameraOn(true);
          }}
          cameraStream={camera.stream}
          cameraProblem={camera.problem}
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
            <SelfTile
              on={cameraOn}
              stream={camera.stream}
              problem={camera.problem}
              recording={selfRec.recording}
            />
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
            {phase.kind !== 'done' && resumeOnly ? (
              // ends the resume interview and shows the feedback
              <Button className="dock-end" variant="danger" aria-label="End call" onClick={endNow}>
                <PhoneEndIcon />
                <span>End call</span>
              </Button>
            ) : phase.kind !== 'done' && (selfRec.recording || selfRec.video) ? (
              // leaving would lose the student's video, so offer the download first
              <Button
                className="dock-end"
                variant="danger"
                aria-label="End call"
                onClick={() => {
                  interrupt();
                  selfRec.stop();
                  setLeaving(true);
                }}
              >
                <PhoneEndIcon />
                <span>End call</span>
              </Button>
            ) : phase.kind !== 'done' ? (
              <LinkButton className="dock-end" variant="danger" to={leaveTo} aria-label="End call">
                <PhoneEndIcon />
                <span>End call</span>
              </LinkButton>
            ) : (
              // the call is over: point to the feedback below
              <Button
                className="dock-end"
                variant="primary"
                aria-label={resumeOnly ? 'See feedback' : 'See results'}
                onClick={showResults}
              >
                <ListIcon />
                <span>{resumeOnly ? 'See feedback' : 'See results'}</span>
              </Button>
            )}
            {canFullscreen && phase.kind !== 'done' && (
              <DockButton
                label={fullscreen ? 'Exit full screen' : 'Full screen'}
                pressed={fullscreen}
                onClick={toggleFullscreen}
              >
                <FullscreenIcon exit={fullscreen} />
              </DockButton>
            )}
            <DockButton
              label={cameraOn ? 'Hide camera' : 'Show camera'}
              pressed={cameraOn}
              onClick={() => setCameraOn((c) => !c)}
            >
              <CameraIcon off={!cameraOn} />
            </DockButton>
            {cameraOn && camera.stream && (
              <DockButton
                label={selfRec.recording ? 'Stop video' : 'Record video'}
                pressed={selfRec.recording}
                onClick={() => (selfRec.recording ? selfRec.stop() : void selfRec.start())}
              >
                <RecordIcon on={selfRec.recording} />
              </DockButton>
            )}
            <DockButton label={`Skip ${who.name}`} disabled={!line} onClick={lineDone}>
              <SkipIcon />
            </DockButton>
          </div>

          <div className="call-panel">
            {selfRec.problem && <Alert tone="warning">{selfRec.problem}</Alert>}
            {selfRec.url && !selfRec.recording && phase.kind !== 'done' && (
              <Card className="call-download">
                <div>
                  <h2>Your video is ready</h2>
                  <p className="muted">
                    It is only on this device. ClearTech never uploads or keeps it, so download it
                    now if you want to watch yourself back.
                  </p>
                </div>
                <div className="call-download-actions">
                  <a className="btn btn-primary" href={selfRec.url} download={selfRec.fileName}>
                    <DownloadIcon />
                    Download my video
                  </a>
                  {leaving && <LinkButton to={leaveTo}>Leave the call</LinkButton>}
                </div>
              </Card>
            )}
            {leaving && !selfRec.url && <p className="muted">Finishing your video...</p>}
            <CallStatus
              phase={phase}
              name={who.name}
              total={resumeOnly ? 0 : questions.length}
              resumeTotal={resumeOnly ? resumeQuestions.length : 0}
            />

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
                  Answer now
                </Button>
              </Card>
            )}

            {phase.kind === 'answer' && (
              <QuestionRecorder
                key={questions[phase.i].id}
                sessionId={sessionId ?? ''}
                q={questions[phase.i]}
                index={phase.i}
                total={questions.length}
                saved={saved?.get(questions[phase.i].id)}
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
                    Answer now
                  </Button>
                )}
              </Card>
            )}

            {(phase.kind === 'resume-ask' || phase.kind === 'resume-answer') && (
              <Card className="call-followup">
                <p className="call-label">
                  {phase.depth > 0
                    ? 'Follow-up on your resume, just for practice'
                    : 'About your resume, just for practice'}
                </p>
                <h2>{phase.question}</h2>
                {phase.kind === 'resume-answer' ? (
                  <FollowUpRecorder
                    key={`${phase.r}-${phase.depth}`}
                    skipLabel={phase.depth > 0 ? 'Skip to the next question' : 'Skip question'}
                    onSend={(audio) => sendResumeReply(phase.r, phase.depth, phase.question, audio)}
                    onSkip={() => skipResume(phase.r, phase.question)}
                    onUnsavedChange={followUpUnsaved}
                  />
                ) : (
                  <Button
                    onClick={() => {
                      interrupt();
                      setPhase({ ...phase, kind: 'resume-answer' });
                    }}
                  >
                    Answer now
                  </Button>
                )}
              </Card>
            )}

            {(phase.kind === 'react' || phase.kind === 'resume-react') && phase.text && (
              <Card className="call-followup">
                <p className="call-label">{who.name}</p>
                <p>{phase.text}</p>
              </Card>
            )}

            {phase.kind === 'done' && (
              <Card className="call-done">
                <h2>Interview finished</h2>
                <p>
                  {resumeOnly
                    ? 'Practice feedback, not a score. Nothing here is saved, so read it now.'
                    : 'See your scores for every answer, with tips and a model answer for each one.'}
                </p>
                {selfRec.url && (
                  <p className="muted">
                    Your video is only on this device. Download it before you leave this page, or it
                    is gone.
                  </p>
                )}
                <div className="call-download-actions">
                  {selfRec.url && (
                    <a className="btn btn-primary" href={selfRec.url} download={selfRec.fileName}>
                      <DownloadIcon />
                      Download my video
                    </a>
                  )}
                  {resumeOnly ? (
                    <LinkButton variant={selfRec.url ? 'secondary' : 'primary'} to="/">
                      Back to topics
                    </LinkButton>
                  ) : (
                    <LinkButton
                      variant={selfRec.url ? 'secondary' : 'primary'}
                      to={`/session/${sessionId}/summary`}
                    >
                      See your results
                    </LinkButton>
                  )}
                </div>
              </Card>
            )}

            {phase.kind === 'done' && resumeOnly && <ResumeFeedback feedback={feedback} />}
          </div>
        </>
      )}
    </section>
  );
}

/** Before the call, like the "ready to join?" screen of a video call. */
function Lobby({
  left,
  who,
  setWho,
  style,
  setStyle,
  askFollowUps,
  setAskFollowUps,
  resumeOnly,
  resume,
  setResume,
  callName,
  setCallName,
  cameraOn,
  setCameraOn,
  recordMe,
  setRecordMe,
  cameraStream,
  cameraProblem,
  onJoin,
}: {
  left: number;
  who: Interviewer;
  setWho: (i: Interviewer) => void;
  style: InterviewerStyle;
  setStyle: (s: InterviewerStyle) => void;
  askFollowUps: boolean;
  setAskFollowUps: (v: boolean) => void;
  resumeOnly: boolean;
  resume: { name: string; text: string } | null;
  setResume: (r: { name: string; text: string } | null) => void;
  callName: string;
  setCallName: (n: string) => void;
  cameraOn: boolean;
  setCameraOn: (v: boolean) => void;
  recordMe: boolean;
  setRecordMe: (v: boolean) => void;
  cameraStream: MediaStream | null;
  cameraProblem: string | null;
  onJoin: () => void;
}) {
  const stopSample = useRef<(() => void) | null>(null);
  const [sampling, setSampling] = useState<string | null>(null);
  useEffect(() => () => stopSample.current?.(), []);
  const [reading, setReading] = useState(false);
  const needsResume = resumeOnly && !resume;
  const [resumeProblem, setResumeProblem] = useState<string | null>(null);

  async function addResume(file: File | undefined) {
    if (!file) return;
    setResumeProblem(null);
    setReading(true);
    try {
      const read = await readResume(file);
      setResume({ name: file.name, text: read.text });
      setCallName(read.firstName ?? '');
    } catch (e) {
      setResumeProblem(
        e instanceof ResumeReadError ? e.message : "We couldn't read that file. Try another one.",
      );
    } finally {
      setReading(false);
    }
  }

  function hear(i: Interviewer) {
    stopSample.current?.();
    setSampling(i.id);
    stopSample.current = speak(LINES.sample(i.name), {
      muted: false,
      voices: i.voices,
      onEnd: () => setSampling(null),
    });
  }

  return (
    <div className="call-lobby-wrap">
      <div className="call-lobby-grid">
        <div className="call-preview">
          <div className={sampling === who.id ? 'call-tile is-speaking' : 'call-tile'}>
            <InterviewerFace look={who.look} speaking={sampling === who.id} />
            <span className="call-plate">
              <span>{`${who.name}, AI interviewer`}</span>
            </span>
            <button type="button" className="call-preview-hear" onClick={() => hear(who)}>
              <SpeakerIcon />
              {`Hear ${who.name}`}
            </button>
          </div>
          <div className="call-tile call-self call-preview-self">
            <SelfView stream={cameraOn ? cameraStream : null} />
            {!cameraOn && <span className="call-self-hint">Camera off</span>}
          </div>
          <div className="call-preview-controls" role="radiogroup" aria-label="How you practise">
            <button
              type="button"
              role="radio"
              aria-checked={!recordMe}
              className={!recordMe ? 'pv-btn is-on' : 'pv-btn'}
              onClick={() => {
                setRecordMe(false);
                setCameraOn(false);
              }}
            >
              <MicIcon />
              Voice only
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={recordMe}
              disabled={!!cameraProblem}
              className={recordMe ? 'pv-btn is-on' : 'pv-btn'}
              onClick={() => setRecordMe(true)}
            >
              <RecordIcon />
              Record me
            </button>
          </div>
          <p className="call-seg-hint">
            {recordMe
              ? 'Your camera is recorded on this device only. Download the video at the end.'
              : 'Just your voice. No camera.'}
          </p>
          {cameraProblem && cameraOn && <p className="muted small">{cameraProblem}</p>}
        </div>

        <div className="call-lobby">
          <h2>Ready to join?</h2>
          <p className="muted">
            {resumeOnly
              ? `${who.name} will ask you about the projects and experience on your resume, with follow-up questions like a real interview.`
              : `${who.name} will ask you ${left} question${left === 1 ? '' : 's'} out loud.`}
            {!resumeOnly && askFollowUps ? ' After each answer there is one short follow-up.' : ''}
          </p>

          {resumeOnly && (
            <div className="call-resume">
              <div className="call-resume-text">
                <strong>Your resume</strong>
                {resume ? (
                  <span className="call-resume-file">{resume.name}</span>
                ) : (
                  <span>Add a PDF or text file to start.</span>
                )}
                <span className="call-seg-hint">
                  Read on your device. Your name and contact details never leave it.
                </span>
              </div>
              {resume ? (
                <Button onClick={() => setResume(null)}>Remove</Button>
              ) : (
                <label
                  className={reading ? 'btn call-resume-pick is-busy' : 'btn call-resume-pick'}
                >
                  {reading ? 'Reading...' : 'Add resume'}
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.txt,application/pdf,text/plain"
                    aria-label="Add resume (PDF)"
                    disabled={reading}
                    onChange={(e) => {
                      void addResume(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
              {resume && (
                <label className="call-resume-name">
                  <span>{who.name} will call you</span>
                  <input
                    className="input"
                    type="text"
                    value={callName}
                    maxLength={40}
                    placeholder="Your first name"
                    autoComplete="given-name"
                    onChange={(e) => setCallName(e.target.value.replace(/[^\p{L}' -]/gu, ''))}
                  />
                </label>
              )}
              {resumeProblem && (
                <p className="call-resume-problem" role="alert">
                  {resumeProblem}
                </p>
              )}
            </div>
          )}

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
                  <span className="call-person-face">
                    <InterviewerFace look={i.look} scene={false} />
                  </span>
                  <span className="call-person-name">{i.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {!resumeOnly && (
            <label className="call-switch">
              <input
                type="checkbox"
                role="switch"
                checked={askFollowUps}
                onChange={(e) => setAskFollowUps(e.target.checked)}
              />
              <span className="call-switch-track" aria-hidden="true" />
              <span className="call-switch-text">
                <strong>Follow-up questions</strong>
                <span>Practice only. Not saved or scored.</span>
              </span>
            </label>
          )}

          {(askFollowUps || resumeOnly) && (
            <fieldset className="call-choice">
              <legend>Interviewer style</legend>
              <div className="call-seg">
                {INTERVIEWER_STYLES.map((st) => (
                  <label key={st} className={st === style ? 'call-seg-btn is-on' : 'call-seg-btn'}>
                    <input
                      type="radio"
                      name="style"
                      value={st}
                      checked={st === style}
                      onChange={() => setStyle(st)}
                    />
                    <span>{STYLE_LABELS[st].label}</span>
                  </label>
                ))}
              </div>
              <p className="call-seg-hint">
                {resumeOnly
                  ? `${STYLE_LABELS[style].hint}. Changes how the questions and follow-ups sound.`
                  : `${STYLE_LABELS[style].hint}. Changes how the follow-ups sound. Your score isn't affected.`}
              </p>
            </fieldset>
          )}

          {needsResume && <p className="call-seg-hint call-join-hint">Add your resume to start.</p>}
          <Button variant="primary" className="call-join" onClick={onJoin} disabled={needsResume}>
            Start interview
          </Button>
        </div>
      </div>
    </div>
  );
}

/** One line that always says what is happening and whose turn it is, plus progress dots. */
function CallStatus({
  phase,
  name,
  total,
  resumeTotal,
}: {
  phase: Phase;
  name: string;
  /** topic questions (0 for the resume interview) */
  total: number;
  /** resume questions */
  resumeTotal: number;
}) {
  const resumePart = phase.kind.startsWith('resume');
  const finished = phase.kind === 'outro' || phase.kind === 'done';
  const i = 'i' in phase ? phase.i : finished || resumePart ? total : 0;
  const r = 'r' in phase ? phase.r : finished ? resumeTotal : 0;
  const status: Record<Phase['kind'], [string, 'them' | 'you' | 'done']> = {
    lobby: ['', 'them'],
    intro: [`${name} is introducing the interview`, 'them'],
    ask: [`${name} is asking question ${i + 1}`, 'them'],
    answer: ['Your turn: record your answer, listen back, then submit', 'you'],
    'followup-ask': [`${name} is asking a practice follow-up`, 'them'],
    'followup-answer': ["Your turn: answer now. Press I'm done when you finish", 'you'],
    'followup-wait': [`${name} is listening to your reply`, 'them'],
    react: [`${name} is replying`, 'them'],
    'resume-load': [`${name} is reading your resume`, 'them'],
    'resume-ask': [`${name} is asking about your resume`, 'them'],
    'resume-answer': ["Your turn: answer now. Press I'm done when you finish", 'you'],
    'resume-wait': [`${name} is listening to your reply`, 'them'],
    'resume-react': [`${name} is replying`, 'them'],
    outro: [`${name} is wrapping up`, 'them'],
    done: ['All questions answered', 'done'],
  };
  const [text, who] = status[phase.kind];
  // dots for whichever part we're in
  const onResume = resumeTotal > 0 && (resumePart || (finished && total === 0));
  const count = onResume ? resumeTotal : total;
  const at = onResume ? r : i;
  const label = onResume
    ? finished
      ? 'Resume questions done'
      : `Resume question ${Math.min(r + 1, resumeTotal)} of ${resumeTotal}`
    : finished
      ? `${total} of ${total} done`
      : `Question ${Math.min(i + 1, total)} of ${total}`;
  return (
    <div className={`call-status is-${who}`}>
      <p className="call-status-now" aria-live="polite">
        <span className="call-status-dot" aria-hidden="true" />
        {text}
      </p>
      {count > 0 && !(resumePart && !onResume) && (
        <div className="call-steps">
          <span>{label}</span>
          <ol aria-hidden="true">
            {Array.from({ length: count }, (_, k) => (
              <li key={k} className={k < at ? 'is-done' : k === at ? 'is-now' : undefined} />
            ))}
          </ol>
        </div>
      )}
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

/** Three little bars that move while someone is talking, like the speaker icon in a video call. */
function TalkingBars() {
  return (
    <span className="call-bars" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

/** The interviewer: a recorded video if we have one for this line, otherwise the drawn person. */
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

  const speaking = !!line && !muted;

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
        <InterviewerFace look={who.look} speaking={speaking} />
      )}
      <p className={captions ? 'call-caption' : 'call-caption sr-only'} aria-live="polite">
        {line?.text ?? ''}
      </p>
      <span className="call-plate">
        {speaking ? <TalkingBars /> : muted ? <SpeakerIcon off /> : null}
        <span>{`${who.name}, AI interviewer`}</span>
      </span>
    </div>
  );
}

/** The live camera picture, mirrored like every video call. */
function SelfView({ stream }: { stream: MediaStream | null }) {
  const video = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  if (!stream)
    return (
      <div className="call-self-off">
        <span className="call-self-face" aria-hidden="true">
          You
        </span>
      </div>
    );
  return <video ref={video} autoPlay muted playsInline aria-label="Your camera" />;
}

/** The student's own tile. The picture never leaves the browser. */
function SelfTile({
  on,
  stream,
  problem,
  recording,
}: {
  on: boolean;
  stream: MediaStream | null;
  problem: string | null;
  recording: boolean;
}) {
  return (
    <div className="call-tile call-self">
      <SelfView stream={on && !problem ? stream : null} />
      {(!on || problem) && <span className="call-self-hint">{problem ?? 'Camera off'}</span>}
      {recording ? (
        <span className="call-rec-badge">
          <span className="rec-dot" aria-hidden="true" />
          REC
        </span>
      ) : (
        on && stream && <span className="call-private">Not recorded</span>
      )}
      <span className="call-plate">
        <span>You</span>
      </span>
    </div>
  );
}

/** A short spoken reply to the follow-up. Up to 90 seconds. */
function FollowUpRecorder({
  onSend,
  onSkip,
  onUnsavedChange,
  skipLabel = 'Skip follow-up',
}: {
  skipLabel?: string;
  onSend: (audio: Blob) => void;
  onSkip: () => void;
  onUnsavedChange: (unsaved: boolean) => void;
}) {
  // like a real interview: the mic opens after the question and "I'm done" sends the reply
  const rec = useRecorder(90);
  const recording = rec.state === 'recording';
  const started = useRef(false);
  const sendWhenStopped = useRef(false);
  const startRec = rec.start;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void startRec();
  }, [startRec]);
  useEffect(() => onUnsavedChange(recording), [recording, onUnsavedChange]);
  useEffect(() => () => onUnsavedChange(false), [onUnsavedChange]);

  // send when they press "I'm done" or time runs out
  const blob = rec.blob;
  const reset = rec.reset;
  useEffect(() => {
    if (!blob || !(sendWhenStopped.current || rec.timedOut)) return;
    sendWhenStopped.current = false;
    reset();
    onSend(blob);
  }, [blob, rec.timedOut, reset, onSend]);

  return (
    <div className="recorder">
      {recording ? (
        <>
          <span className="rec-status">
            <span className="rec-dot" aria-hidden="true" />
            Listening · {mmss(90 - rec.elapsed)} left
          </span>
          <Button
            variant="primary"
            onClick={() => {
              sendWhenStopped.current = true;
              rec.stop();
            }}
          >
            I'm done
          </Button>
        </>
      ) : rec.problem ? (
        <Button variant="primary" onClick={() => void rec.start()}>
          Try the microphone again
        </Button>
      ) : (
        <span className="rec-status">Opening your microphone...</span>
      )}
      <Button onClick={onSkip}>{skipLabel}</Button>
      {rec.problem && <MicHelp problem={rec.problem} />}
    </div>
  );
}
