import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';
import { BrandMark } from '../components/BrandMark.tsx';
import { OtpInput } from '../components/OtpInput.tsx';
import { RobotScene } from '../components/RobotScene.tsx';
import { robotCue } from '../lib/robotCue.ts';
import { Alert, Button, Input, usePageTitle } from '../components/ui/index.ts';
import { INTERVIEW_CALL } from '../lib/features.ts';

export function LoginPage() {
  usePageTitle('Log in');
  const { status, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expires, setExpires] = useState<number | null>(null);
  const [wait, setWait] = useState(0);

  // a short pause before a new code can be sent
  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  // the robot shakes its head when something goes wrong
  useEffect(() => {
    if (error) robotCue({ type: 'shake' });
  }, [error]);

  const lookAtForm = () => robotCue({ type: 'look', x: -0.9, y: 0.25 });
  const lookAway = () => robotCue({ type: 'reset' });
  const notMun = email.includes('@') && !/@mun\.ca$/i.test(email.trim());

  if (status === 'in') return <Navigate to={from} replace />;

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.requestCode(email);
      setExpires(Math.round(res.expiresInSec / 60));
      setCode('');
      setStep('code');
      setWait(30);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.verifyCode(email, code);
      robotCue({ type: 'nod' });
      await refresh();
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-form">
        <Link to="/welcome" className="auth-brand">
          <BrandMark />
          ClearTech
        </Link>

        <div className="auth-body">
          <ol className="auth-steps" aria-label="Log in steps">
            <li className={step === 'email' ? 'is-current' : 'is-done'}>Email</li>
            <li className={step === 'code' ? 'is-current' : undefined}>Code</li>
          </ol>
          {step === 'email' ? (
            <form className="stack" onSubmit={sendCode}>
              <h1>Log in</h1>
              <p className="sub">
                Log in with your MUN email. We'll send you a 6&#8209;digit code.
              </p>
              {params.get('expired') && (
                <Alert tone="warning">Your session expired. Please log in again.</Alert>
              )}
              <Input
                id="login-email"
                label="MUN email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={lookAtForm}
                onBlur={lookAway}
                placeholder="you@mun.ca"
                hint={notMun ? 'Use your @mun.ca email address.' : undefined}
                required
              />
              <Button type="submit" variant="primary" busy={busy} busyText="Sending...">
                Send code
              </Button>
              <p className="auth-note">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <rect x="4" y="9" width="12" height="8" rx="2" />
                  <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
                </svg>
                No password needed. Your answers are stored under a participant code, not your name.
              </p>
            </form>
          ) : (
            <form className="stack" onSubmit={verify}>
              <h1>Check your email</h1>
              <p className="sub">
                We sent a 6-digit code to <strong>{email}</strong>.
                {expires ? ` It expires in ${expires} minutes.` : ''}
              </p>
              <OtpInput value={code} onChange={setCode} autoFocus onFocus={lookAtForm} onBlur={lookAway} />
              <p className="auth-dev">Can't find it? Check your junk or spam folder.</p>
              <Button
                type="submit"
                variant="primary"
                busy={busy}
                busyText="Checking..."
                disabled={code.length !== 6}
              >
                Log in
              </Button>
              <div className="row">
                <Button size="sm" disabled={busy || wait > 0} onClick={() => void sendCode()}>
                  {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
                </Button>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setStep('email');
                  }}
                >
                  Use a different email
                </Button>
              </div>
            </form>
          )}
          {error && <Alert tone="error">{error}</Alert>}
        </div>

        <p className="auth-foot">
          First time here? Logging in creates your account. <Link to="/welcome">What is ClearTech?</Link>
        </p>
      </div>

      <aside className="auth-panel" aria-label="What happens after you log in">
        <div className="auth-glow" aria-hidden="true" />
        <RobotScene />
        <div className="auth-panel-text">
          <p className="auth-panel-line">
            {INTERVIEW_CALL
              ? 'Talk to an AI interviewer. Every mark explained.'
              : 'Four questions. About 30 minutes. Every mark explained.'}
          </p>
          <ol className="auth-panel-steps">
            <li>Accept the consent form</li>
            <li>Check your microphone</li>
            <li>{INTERVIEW_CALL ? 'Answer, voice or video' : 'Answer out loud'}</li>
          </ol>
        </div>
      </aside>
    </div>
  );
}
