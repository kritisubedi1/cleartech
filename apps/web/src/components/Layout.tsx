import { Link, Outlet } from 'react-router-dom';

export function Layout() {
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          ClearTech
        </Link>
        <span className="tagline">Technical interview practice with two separate scores</span>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
