import { useCallback, useEffect, useState } from 'react';
import type { AnswerStatus } from '@cleartech/shared';
import { ApiRequestError, errorMessage } from './api.ts';

/** Loads admin data, with a refresh function and a friendly 403 message. */
export function useAdminData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<{ forbidden: boolean; text: string } | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [busy, setBusy] = useState(true);
  // bumping this re-runs the effect below, which does the actual load
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    load()
      .then(
        (d) => {
          if (!live) return;
          setData(d);
          setError(null);
          setLoadedAt(new Date());
        },
        (e) => {
          if (!live) return;
          setError({
            forbidden: e instanceof ApiRequestError && e.status === 403,
            text: errorMessage(e),
          });
        },
      )
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [load, tick]);

  const refresh = useCallback(() => {
    setBusy(true);
    setTick((t) => t + 1);
  }, []);

  return { data, error, loadedAt, busy, refresh };
}

export const STATUS_LABEL: Record<AnswerStatus, string> = {
  UPLOADED: 'Uploaded',
  TRANSCRIBING: 'Transcribing',
  TRANSCRIBED: 'Transcribed',
  SCORING: 'Scoring',
  COMPLETE: 'Complete',
  FAILED: 'Failed',
};

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

/** "just now", "5 minutes ago", "yesterday", "3 days ago" ... */
export function timeAgo(when: Date | string, now = new Date()): string {
  const d = typeof when === 'string' ? new Date(when) : when;
  const sec = Math.round((d.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 45) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(sec / 86400), 'day');
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d);
}
