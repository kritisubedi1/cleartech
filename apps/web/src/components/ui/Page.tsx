import type { ReactNode } from 'react';
import { usePageTitle } from './usePageTitle.ts';

interface PageProps {
  title: string;
  eyebrow?: string;
  intro?: ReactNode;
  /** a small link above the heading, like "Back" */
  back?: ReactNode;
  /** narrow for small forms like login */
  width?: 'normal' | 'narrow';
  children?: ReactNode;
}

// every page gets the same heading block and spacing
export function Page({ title, eyebrow, intro, back, width = 'normal', children }: PageProps) {
  usePageTitle(title);
  return (
    <div className={width === 'narrow' ? 'page page-narrow' : 'page'}>
      <header className="page-head">
        {back}
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {intro && <p className="intro">{intro}</p>}
      </header>
      {children}
    </div>
  );
}
