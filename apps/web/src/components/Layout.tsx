import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth-context.ts';
import { BrandMark } from './BrandMark.tsx';
import type { ProfileResponse } from '@cleartech/shared';
import {
  BookIcon,
  ChartIcon,
  ClipboardIcon,
  DownloadIcon,
  GridIcon,
  ListIcon,
  MicIcon,
  ShieldIcon,
  UsersIcon,
} from './icons.tsx';
import { Button, Loading } from './ui/index.ts';

/** Full footer for visitors who aren't logged in (landing and login pages). */
function PublicFooter() {
  return (
    <footer className="pub-footer">
      <div className="pub-footer-inner">
        <div className="pub-footer-brand">
          <span className="brand">
            <BrandMark />
            ClearTech
          </span>
          <p>Speak your answer. See every mark.</p>
          <Link to="/login" className="pub-footer-cta">
            Start practising
          </Link>
        </div>
        <nav aria-label="Practice">
          <h2>Practice</h2>
          <a href="/welcome#how">How it works</a>
          <a href="/welcome#results">Your two results</a>
          <Link to="/login">Log in</Link>
        </nav>
        <nav aria-label="Trust">
          <h2>Trust</h2>
          <a href="/welcome#privacy">Privacy</a>
          <Link to="/how-scoring-works">How scoring works</Link>
          <Link to="/your-data">Your data</Link>
        </nav>
        <nav aria-label="Project">
          <h2>Project</h2>
          <span>ENGI 9837 capstone</span>
          <span>Memorial University of Newfoundland</span>
          <a href="mailto:kritis@mun.ca">Contact the team</a>
        </nav>
      </div>
      <div className="pub-footer-base">
        <p>
          © 2026 ClearTech team. A student project, not an official Memorial University service.
        </p>
        <a href="#main">Back to top</a>
      </div>
    </footer>
  );
}

/** Full footer inside the app, with links that work when you're logged in. */
function AppFooter({ evaluator, admin }: { evaluator: boolean; admin: boolean }) {
  return (
    <footer className="pub-footer app-footer">
      <div className="pub-footer-inner">
        <div className="pub-footer-brand">
          <span className="brand">
            <BrandMark />
            ClearTech
          </span>
          <p>Speak your answer. See every mark.</p>
        </div>
        <nav aria-label="Practice">
          <h2>{evaluator ? 'Grading' : 'Practice'}</h2>
          {evaluator ? (
            <>
              {admin && <Link to="/admin">Admin overview</Link>}
              <Link to="/grader">Answers to grade</Link>
              {admin && <Link to="/admin/exports">Data export</Link>}
            </>
          ) : (
            <>
              <Link to="/">New interview</Link>
              <Link to="/progress">My progress</Link>
              <Link to="/setup">Test your microphone</Link>
            </>
          )}
        </nav>
        <nav aria-label="Learn">
          <h2>Learn</h2>
          <Link to="/how-scoring-works">How scoring works</Link>
          <Link to="/your-data">Your data</Link>
        </nav>
        <nav aria-label="Project">
          <h2>Project</h2>
          <span>ENGI 9837 capstone</span>
          <span>Memorial University of Newfoundland</span>
          <a href="mailto:kritis@mun.ca">Contact the team</a>
        </nav>
      </div>
      <div className="pub-footer-base">
        <p>
          © 2026 ClearTech team. A student project, not an official Memorial University service.
        </p>
        <a href="#main">Back to top</a>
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
  const admin = profile?.role === 'ADMIN';

  // logged out (login page): no sidebar
  if (status !== 'in')
    return (
      <div className="shell">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <main id="main" className="content" tabIndex={-1}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
        <PublicFooter />
      </div>
    );

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to={admin ? '/admin' : evaluator ? '/grader' : '/'} className="brand">
          <BrandMark />
          ClearTech
        </Link>
        <div className="side-nav">
          {evaluator ? (
            <>
              {admin && (
                <nav className="side-group" aria-label="Study">
                  <span className="side-label">Study</span>
                  <NavLink to="/admin" end className={linkClass}>
                    <GridIcon />
                    Overview
                  </NavLink>
                  <NavLink to="/admin/participants" className={linkClass}>
                    <UsersIcon />
                    Participants
                  </NavLink>
                  <NavLink to="/admin/questions" className={linkClass}>
                    <ListIcon />
                    Question bank
                  </NavLink>
                </nav>
              )}
              <nav className="side-group" aria-label="Grading">
                <span className="side-label">Grading</span>
                <NavLink to="/grader" className={linkClass}>
                  <ClipboardIcon />
                  Answers to grade
                </NavLink>
                {admin && (
                  <NavLink to="/results" className={linkClass}>
                    <ChartIcon />
                    Results
                  </NavLink>
                )}
              </nav>
              {admin && (
                <nav className="side-group" aria-label="Data">
                  <span className="side-label">Data</span>
                  <NavLink to="/admin/exports" className={linkClass}>
                    <DownloadIcon />
                    Data export
                  </NavLink>
                </nav>
              )}
            </>
          ) : (
            <>
              <nav className="side-group" aria-label="Practice">
                <span className="side-label">Practice</span>
                <NavLink to="/" end className={linkClass}>
                  <MicIcon />
                  New interview
                </NavLink>
                <NavLink to="/progress" className={linkClass}>
                  <ChartIcon />
                  My progress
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
        </div>
        <div className="side-foot">
          <span className="side-avatar" aria-hidden="true">
            {admin ? 'AD' : evaluator ? 'EV' : (profile?.participantCode ?? '..').slice(0, 3)}
          </span>
          <div className="side-who">
            <span className="muted">
              {admin ? 'Admin' : evaluator ? 'Evaluator' : 'Participant code'}
            </span>
            <span className="code">
              {profile
                ? evaluator
                  ? (profile.displayName ?? 'Evaluator')
                  : profile.participantCode
                : '...'}
            </span>
          </div>
          <Button size="sm" className="side-logout" onClick={() => void logout()}>
            Log out
          </Button>
        </div>
      </aside>
      <div className="app-main">
        <main id="main" className="content" tabIndex={-1}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
        <AppFooter evaluator={evaluator} admin={admin} />
      </div>
    </div>
  );
}
