import { useState } from 'react';
import { api, errorMessage } from '../lib/api.ts';
import { AdminHead } from '../components/AdminBits.tsx';
import { DownloadIcon } from '../components/icons.tsx';
import { Alert, Button } from '../components/ui/index.ts';

type Name = 'criterion-scores' | 'answers' | 'delivery';

const FILES: { name: Name; title: string; about: string; rows: string }[] = [
  {
    name: 'criterion-scores',
    title: 'Criterion scores',
    about:
      'Every mark on every criterion, from the AI and from each grader. This is the file analysis/agreement.py reads.',
    rows: 'One row per answer, criterion and rater',
  },
  {
    name: 'answers',
    title: 'Answers',
    about:
      'Totals from the AI and the graders, delivery numbers and the transcript check, side by side.',
    rows: 'One row per finished answer',
  },
  {
    name: 'delivery',
    title: 'Delivery',
    about: 'Pace, filler words and pauses for each answer. These are never part of the score.',
    rows: 'One row per answer with delivery numbers',
  },
];

/** Research CSV downloads for the logged-in admin. */
export function AdminExportsPage() {
  const [busy, setBusy] = useState<Name | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function download(name: Name, title: string) {
    setBusy(name);
    setMsg(null);
    try {
      await api.downloadExport(name);
      setMsg({ tone: 'success', text: `${title} downloaded.` });
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="gd ad">
      <AdminHead
        title="Data export"
        intro="Download the research data as CSV files for the analysis scripts."
      />

      <p className="ad-privacy">
        These files use participant codes only. Transcripts, notes and comments are left out because
        someone might have written a name in them, and each file is checked for personal data before
        it is sent. Save them to the approved secure drive, never inside the repo.
      </p>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <ul className="ad-exports">
        {FILES.map((f) => (
          <li key={f.name} className="gd-card">
            <div>
              <h2>{f.title}</h2>
              <p>{f.about}</p>
              <span>{f.rows}</span>
            </div>
            <Button
              variant="primary"
              busy={busy === f.name}
              busyText="Preparing..."
              disabled={busy !== null && busy !== f.name}
              onClick={() => void download(f.name, f.title)}
            >
              <DownloadIcon />
              Download CSV
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
