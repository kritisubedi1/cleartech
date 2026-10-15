import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';
import { Alert, Button, Card, Input, Page } from '../components/ui/index.ts';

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
    <Page title="Log in" width="narrow">
      {params.get('expired') && step === 'email' && (
        <Alert tone="warning">Your session expired. Please log in again.</Alert>
      )}
      <Card>
        {step === 'email' ? (
          <form className="stack" onSubmit={sendCode}>
            <p className="muted">
              ClearTech is for MUN students. We'll email you a 6-digit code, no password needed.
            </p>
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
            {info && <Alert tone="info">{info}</Alert>}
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
      </Card>
      {error && <Alert tone="error">{error}</Alert>}
    </Page>
  );
}
