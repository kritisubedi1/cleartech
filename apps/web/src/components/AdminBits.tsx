import type { ReactNode } from 'react';
import type { AnswerStatus } from '@cleartech/shared';
import { STATUS_LABEL, timeAgo } from '../lib/admin.ts';
import { Button, ErrorState, LinkButton, Loading, usePageTitle } from './ui/index.ts';

/** Page heading for admin pages: title and one line on the left, actions on the right. */
export function AdminHead({
  title,
  intro,
  children,
}: {
  title: string;
  intro: ReactNode;
  children?: ReactNode;
}) {
  usePageTitle(title);
  return (
    <header className="gd-head">
      <div>
        <h1>{title}</h1>
        <p>{intro}</p>
      </div>
      {children && <div className="ad-actions">{children}</div>}
    </header>
  );
}

/** What to show while admin data is loading or failed. Returns null when the data is ready. */
export function AdminGate({
  error,
  ready,
  onRetry,
}: {
  error: { forbidden: boolean; text: string } | null;
  ready: boolean;
  onRetry: () => void;
}) {
  if (error)
    return (
      <ErrorState
        title={error.forbidden ? 'This page is for the research admin' : 'Could not load this page'}
        message={
          error.forbidden
            ? 'Your account does not have admin access. Ask the project lead if you need it.'
            : error.text
        }
        action={
          error.forbidden ? (
            <LinkButton to="/">Go to the home page</LinkButton>
          ) : (
            <Button variant="primary" onClick={onRetry}>
              Try again
            </Button>
          )
        }
      />
    );
  if (!ready) return <Loading text="Loading..." />;
  return null;
}

/** "Updated 2 min ago" plus a refresh button. */
export function RefreshButton({
  loadedAt,
  busy,
  onClick,
}: {
  loadedAt: Date | null;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <>
      {loadedAt && <span className="ad-updated">Updated {timeAgo(loadedAt)}</span>}
      <Button size="sm" onClick={onClick} busy={busy} busyText="Refreshing...">
        Refresh
      </Button>
    </>
  );
}

const STATUS_TONE: Record<AnswerStatus, string> = {
  UPLOADED: 'is-busy',
  TRANSCRIBING: 'is-busy',
  TRANSCRIBED: 'is-busy',
  SCORING: 'is-busy',
  COMPLETE: 'is-ok',
  FAILED: 'is-bad',
};

export function StatusPill({ status }: { status: AnswerStatus }) {
  return <span className={`ad-pill ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}
