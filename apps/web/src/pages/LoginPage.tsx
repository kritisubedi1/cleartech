import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';
import { BrandMark } from '../components/BrandMark.tsx';
import { Alert, Button, Input, usePageTitle } from '../components/ui/index.ts';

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
  const [info, setInfo] = useState<string | null>(null);

  if (status === 'in') return <Navigate to={from} replace />;

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.requestCode(email);
      setInfo(`${res.message} It expires in ${Math.round(res.expiresInSec / 60)} minutes.`);
      setCode('');
      setStep('code');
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
        <span className="auth-brand">
          <BrandMark />
          ClearTech
        </span>

        <div className="auth-body">
          {step === 'email' ? (
            <form className="stack" onSubmit={sendCode}>
              <h1>Log in to ClearTech</h1>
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
                placeholder="you@mun.ca"
                required
              />
              <Button type="submit" variant="primary" busy={busy} busyText="Sending...">
                Send code
              </Button>
            </form>
          ) : (
            <form className="stack" onSubmit={verify}>
              <h1>Check your email</h1>
              {info && <p className="sub">{info}</p>}
              <Input
                id="login-code"
                label="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                hint={
                  import.meta.env.DEV
                    ? 'Development: the code is printed in the API terminal.'
                    : undefined
                }
                required
                autoFocus
              />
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
                <Button size="sm" disabled={busy} onClick={() => void sendCode()}>
                  Send a new code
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

        <p className="auth-foot">First time here? Logging in creates your account.</p>
      </div>

      <figure className="auth-visual">
        <img src="/img/practice-headset.jpg" alt="" width={1400} height={933} />
        <div className="chip chip-rec" aria-hidden="true">
          <span className="rec-dot" />
          Recording 0:42 of 3:00
        </div>
        <div className="chip chip-report" aria-hidden="true">
          <strong>Your report</strong>
          <div className="float-row float-content">
            <span>What you said</span>
            <strong>3 / 4</strong>
          </div>
          <div className="float-row float-delivery">
            <span>How you said it</span>
            <span className="muted">notes</span>
          </div>
        </div>
      </figure>
    </div>
  );
}
