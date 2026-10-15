import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth-context.ts';
import { BrandMark } from './BrandMark.tsx';
import { Button } from './ui/index.ts';

export function Layout() {
  const { status, logout } = useAuth();
  return (
    <div className="shell">
      {/* lets keyboard users jump past the header */}
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <BrandMark />
          ClearTech
        </Link>
        <span className="tagline">Technical interview practice</span>
        {status === 'in' && (
          <Button size="sm" className="logout" onClick={() => void logout()}>
            Log out
          </Button>
        )}
      </header>
      <main id="main" className="content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
