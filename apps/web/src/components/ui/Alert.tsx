import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'warning' | 'info';

interface AlertProps {
  tone?: Tone;
  title?: string;
  children: ReactNode;
}

// errors interrupt the screen reader, the rest are read politely
export function Alert({ tone = 'info', title, children }: AlertProps) {
  return (
    <div className={`alert alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {title && <p className="alert-title">{title}</p>}
      <div>{children}</div>
    </div>
  );
}
