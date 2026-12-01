import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TRACK_LABELS, TRACKS, type Track } from '@cleartech/shared';
import { api, errorMessage } from '../lib/api.ts';
import {
  classifyMicError,
  MIC_CHECKED_KEY,
  micSupportProblem,
  pickRecordingType,
  type MicProblem,
} from '../lib/microphone.ts';
import { useMicLevel } from '../lib/useMicLevel.ts';
import { MicHelp } from '../components/MicHelp.tsx';
import { Alert, Badge, Button, Card, LinkButton, Loading, Page } from '../components/ui/index.ts';

const TEST_SECONDS = 5;

type Step = 'intro' | 'asking' | 'ready' | 'problem';

// Mic check before the first interview (CT-13).
// /setup?track=DSA checks the mic and then starts that topic; plain /setup just checks the mic.
export function SetupPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const track = TRACKS.find((t) => t === params.get('track')) ?? null;
  // /setup?next=resume goes to the resume interview after the mic check
  const forResume = !track && params.get('next') === 'resume';

  const [problem, setProblem] = useState<MicProblem | null>(() => micSupportProblem());
  const [step, setStep] = useState<Step>(() => (micSupportProblem() ? 'problem' : 'intro'));
  const [stream, setStream] = useState<MediaStream | null>(null);
  const { level, heard } = useMicLevel(stream);

  const [testing, setTesting] = useState(false);
  const [testUrl, setTestUrl] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const testTimer = useRef<number | null>(null);

  // turn the mic off when the student leaves the page
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => () => void (testUrl && URL.revokeObjectURL(testUrl)), [testUrl]);
  useEffect(() => () => void (testTimer.current && window.clearTimeout(testTimer.current)), []);

  async function askForMic() {
    setProblem(null);
    setStep('asking');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      setStream(s);
      setStep('ready');
    } catch (err) {
      setProblem(classifyMicError(err));
      setStep('problem');
    }
  }

  function recordTest() {
    if (!stream) return;
    try {
      const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        setTestUrl(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || type })));
        setTesting(false);
      };
      setTestUrl(null);
      setTesting(true);
      rec.start();
      testTimer.current = window.setTimeout(() => rec.stop(), TEST_SECONDS * 1000);
    } catch {
      setProblem('unknown');
      setStep('problem');
    }
  }

  async function startInterview(t: Track) {
    setStarting(true);
    setError(null);
    try {
      const s = await api.startSession({ track: t });
      sessionStorage.setItem(MIC_CHECKED_KEY, '1');
      sessionStorage.setItem(`session:${s.sessionId}`, JSON.stringify(s));
      nav(`/session/${s.sessionId}`);
    } catch (err) {
      setError(errorMessage(err));
      setStarting(false);
    }
  }

  // insecure page or old browser: "Try again" won't help, they need to switch
  const canRetry = problem !== 'insecure' && problem !== 'unsupported';

  return (
    <Page
      title="Check your microphone"
      eyebrow={track ? TRACK_LABELS[track] : forResume ? 'Resume interview' : 'Before you start'}
      intro="This takes about a minute. You only need to do it once each time you visit."
    >
      <div className="setup">
        <Card className="setup-needs">
          <h2>What you need</h2>
          <ul>
            <li>
              The latest Chrome, Edge, Firefox or Safari on a laptop or desktop. Phones and tablets
              may not work well.
            </li>
            <li>A quiet room. A headset with a microphone gives the clearest recording.</li>
            <li>
              When your browser asks to use the microphone, choose <strong>Allow</strong>.
            </li>
          </ul>
        </Card>

        <Card as="section" className="mic-check" aria-labelledby="mic-title">
          <div className="mic-check-head">
            <h2 id="mic-title">Microphone</h2>
            {step === 'ready' && <Badge tone="success">On</Badge>}
          </div>

          {step === 'intro' && (
            <>
              <p className="muted">
                We only listen while this page is open. Nothing from this check is saved or sent
                anywhere.
              </p>
              <Button variant="primary" onClick={() => void askForMic()}>
                Allow microphone
              </Button>
            </>
          )}

          {step === 'asking' && (
            <Loading text="Waiting for you to choose Allow in your browser..." />
          )}

          {step === 'problem' && problem && (
            <>
              <MicHelp problem={problem} />
              {canRetry && (
                <Button variant="primary" onClick={() => void askForMic()}>
                  Try again
                </Button>
              )}
            </>
          )}

          {step === 'ready' && (
            <>
              <p>Say a sentence out loud, like your name and program, and watch the bar move.</p>
              <div
                className="mic-meter"
                role="meter"
                aria-label="Microphone level"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(level * 100)}
              >
                <span style={{ width: `${level * 100}%` }} />
              </div>
              <p className={heard ? 'mic-heard' : 'muted small'} role="status">
                {heard
                  ? 'We can hear you.'
                  : "Nothing yet. If the bar doesn't move when you talk, check that the right microphone is selected in your computer's sound settings."}
              </p>

              <h3>Listen to yourself (optional)</h3>
              <div className="recorder">
                <Button
                  onClick={recordTest}
                  busy={testing}
                  busyText={`Recording for ${TEST_SECONDS} seconds...`}
                >
                  {testUrl ? 'Record another test' : `Record a ${TEST_SECONDS}-second test`}
                </Button>
                {testUrl && <audio controls src={testUrl} aria-label="Your test recording" />}
              </div>
              {testUrl && (
                <p className="muted small">
                  Can you hear yourself clearly? If it's quiet or muffled, move closer to the
                  microphone or try a headset.
                </p>
              )}
            </>
          )}
        </Card>

        {error && <Alert tone="error">{error}</Alert>}

        <div className="row">
          {track ? (
            <Button
              variant="primary"
              disabled={step !== 'ready'}
              busy={starting}
              busyText="Starting..."
              onClick={() => void startInterview(track)}
            >
              Start {TRACK_LABELS[track]}
            </Button>
          ) : forResume ? (
            step === 'ready' && (
              <LinkButton
                variant="primary"
                to="/resume-interview"
                onClick={() => sessionStorage.setItem(MIC_CHECKED_KEY, '1')}
              >
                Start resume interview
              </LinkButton>
            )
          ) : (
            step === 'ready' && (
              <LinkButton
                variant="primary"
                to="/"
                onClick={() => sessionStorage.setItem(MIC_CHECKED_KEY, '1')}
              >
                Choose a topic
              </LinkButton>
            )
          )}
          {(track || forResume || step !== 'ready') && (
            <LinkButton to="/">Back to topics</LinkButton>
          )}
          {step !== 'ready' && (
            <span className="muted small">Turn on your microphone to continue.</span>
          )}
        </div>
      </div>
    </Page>
  );
}
