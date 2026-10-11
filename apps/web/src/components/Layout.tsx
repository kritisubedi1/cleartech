import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth-context.ts';

export function Layout() {
  const { status, logout } = useAuth();
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          ClearTech
        </Link>
        <span className="tagline">Technical interview practice with two separate scores</span>
        {status === 'in' && (
          <button type="button" className="small logout" onClick={() => void logout()}>
            Log out
          </button>
        )}
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
