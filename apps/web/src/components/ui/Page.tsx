import type { ReactNode } from 'react';

interface PageProps {
  title: string;
  eyebrow?: string;
  intro?: ReactNode;
  /** narrow for small forms like login */
  width?: 'normal' | 'narrow';
  children?: ReactNode;
}

// every page gets the same heading block and spacing
export function Page({ title, eyebrow, intro, width = 'normal', children }: PageProps) {
  return (
    <div className={width === 'narrow' ? 'page page-narrow' : 'page'}>
      <header className="page-head">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {intro && <p className="intro">{intro}</p>}
      </header>
      {children}
    </div>
  );
}
