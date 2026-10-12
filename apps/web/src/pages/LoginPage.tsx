import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';

export function LoginPage() {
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
    <div className="card narrow">
      <h1>Log in</h1>
      {params.get('expired') && step === 'email' && (
        <p className="error">Your session expired. Please log in again.</p>
      )}

      {step === 'email' ? (
        <form className="stack" onSubmit={sendCode}>
          <p className="muted">
            ClearTech is for MUN students. We'll email you a 6-digit code, no password needed.
          </p>
          <label>
            MUN email
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@mun.ca"
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? 'Sending...' : 'Send code'}
          </button>
        </form>
      ) : (
        <form className="stack" onSubmit={verify}>
          {info && <p className="muted">{info}</p>}
          <label>
            6-digit code
            <input
              id="login-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              required
              autoFocus
            />
          </label>
          <button className="primary" disabled={busy || code.length !== 6}>
            {busy ? 'Checking...' : 'Log in'}
          </button>
          <div className="row small">
            <button type="button" disabled={busy} onClick={() => void sendCode()}>
              Send a new code
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setStep('email');
              }}
            >
              Use a different email
            </button>
          </div>
          {import.meta.env.DEV && (
            <p className="muted small">Development: the code is printed in the API terminal.</p>
          )}
        </form>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}
