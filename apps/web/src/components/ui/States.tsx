import type { ReactNode } from 'react';
import { Card } from './Card.tsx';

interface StateProps {
  title: string;
  message?: ReactNode;
  /** a button or link, e.g. "Try again" or "Go home" */
  action?: ReactNode;
}

// nothing to show yet, not a problem
export function EmptyState({ title, message, action }: StateProps) {
  return (
    <Card className="state">
      <h2>{title}</h2>
      {message && <p className="muted">{message}</p>}
      {action}
    </Card>
  );
}

// something went wrong and the page can't show its content
export function ErrorState({
  title = 'Something went wrong',
  message,
  action,
}: Partial<StateProps>) {
  return (
    <Card className="state state-error">
      <div role="alert">
        <h2>{title}</h2>
        {message && <p>{message}</p>}
      </div>
      {action}
    </Card>
  );
}
