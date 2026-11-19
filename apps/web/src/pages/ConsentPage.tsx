import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';
import { Alert, Button, Checkbox, Page } from '../components/ui/index.ts';

// Dr. Wang needs to ok this text before the pilot.
// If you change it, bump CONSENT_VERSION in packages/shared/src/consent.ts
export function ConsentPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.profile().then(
      (p) => {
        if (!p.consentRequired) navigate('/', { replace: true });
      },
      () => undefined,
    );
  }, [navigate]);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.acceptConsent();
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Before you start">
      <form className="cs" onSubmit={accept}>
        <p className="cs-lead">
          ClearTech is a practice tool built by an ENGI 9837 Software Engineering Capstone team at
          Memorial University, supervised by Dr. Jingrong Wang. By using it you take part in a small
          pilot study of the tool.
        </p>

        <div className="cs-grid">
          <section>
            <h2>What we record</h2>
            <ul>
              <li>Your spoken answers to a few technical interview questions.</li>
              <li>
                The audio is turned into text and then deleted. We keep the text, your scores and
                timing data.
              </li>
            </ul>
          </section>

          <section>
            <h2>Who processes it</h2>
            <ul>
              <li>AssemblyAI turns your recording into text.</li>
              <li>Anthropic's Claude scores the technical content of the text.</li>
              <li>Team members may also grade your answers by hand to check the tool.</li>
            </ul>
          </section>

          <section>
            <h2>How you are identified</h2>
            <ul>
              <li>
                Your results are stored under an anonymous participant code (like P07), never your
                name, email or MUN ID.
              </li>
              <li>Your MUN email is only used to log in. It is not stored in readable form.</li>
            </ul>
          </section>

          <section>
            <h2>Your choice</h2>
            <ul>
              <li>Taking part is voluntary and does not affect any course grade.</li>
              <li>
                You can stop at any time. Ask the session facilitator if you want your answers
                removed.
              </li>
            </ul>
          </section>
        </div>

        <div className="cs-agree">
          <Checkbox
            id="consent-agree"
            label="I have read this and I agree to take part."
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              disabled={!agreed}
              busy={busy}
              busyText="Saving..."
            >
              I agree, continue
            </Button>
            <Button disabled={busy} onClick={() => void logout()}>
              I don't want to take part
            </Button>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
        </div>
      </form>
    </Page>
  );
}
