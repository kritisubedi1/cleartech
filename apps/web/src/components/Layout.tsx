import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';
import { BrandMark } from './BrandMark.tsx';
import type { ProfileResponse } from '@cleartech/shared';
import { BookIcon, ClipboardIcon, MicIcon, ShieldIcon } from './icons.tsx';
import { Button } from './ui/index.ts';

function Footer() {
  return (
    <footer className="site-footer">
      <div className="inner">
        <p>ENGI 9837 capstone project, Memorial University of Newfoundland</p>
      </div>
    </footer>
  );
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'side-link active' : 'side-link';

export function Layout() {
  const { status, logout } = useAuth();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const { pathname } = useLocation();
  const firstPage = useRef(true);

  // move focus to the new page so screen readers start reading from the top of it
  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    document.getElementById('main')?.focus();
  }, [pathname]);

  useEffect(() => {
    if (status !== 'in') return;
    api.profile().then(setProfile, () => setProfile(null));
  }, [status]);

  const evaluator = profile !== null && profile.role !== 'PARTICIPANT';

  // logged out (login page): no sidebar
  if (status !== 'in')
    return (
      <div className="shell">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <main id="main" className="content" tabIndex={-1}>
          <Outlet />
        </main>
        <Footer />
      </div>
    );

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to={evaluator ? '/grader' : '/'} className="brand">
          <BrandMark />
          ClearTech
        </Link>
        {evaluator ? (
          <nav className="side-group" aria-label="Grading">
            <span className="side-label">Grading</span>
            <NavLink to="/grader" className={linkClass}>
              <ClipboardIcon />
              Answers to grade
            </NavLink>
          </nav>
        ) : (
          <>
            <nav className="side-group" aria-label="Practice">
              <span className="side-label">Practice</span>
              <NavLink to="/" end className={linkClass}>
                <MicIcon />
                New interview
              </NavLink>
            </nav>
            <nav className="side-group" aria-label="Learn">
              <span className="side-label">Learn</span>
              <NavLink to="/how-scoring-works" className={linkClass}>
                <BookIcon />
                How scoring works
              </NavLink>
              <NavLink to="/your-data" className={linkClass}>
                <ShieldIcon />
                Your data
              </NavLink>
            </nav>
          </>
        )}
        <div className="side-foot">
          <span className="muted">{evaluator ? 'Evaluator' : 'Participant code'}</span>
          <span className="code">
            {profile
              ? evaluator
                ? (profile.displayName ?? 'Evaluator')
                : profile.participantCode
              : '...'}
          </span>
          <Button size="sm" onClick={() => void logout()}>
            Log out
          </Button>
        </div>
      </aside>
      <div className="app-main">
        <main id="main" className="content" tabIndex={-1}>
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
}
