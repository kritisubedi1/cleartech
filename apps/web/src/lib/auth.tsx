import { startTransition, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, UNAUTHORIZED_EVENT } from './api.ts';
import { AuthContext, useAuth, type AuthStatus } from './auth-context.ts';
import { Loading } from '../components/ui/index.ts';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const navigate = useNavigate();

  const refresh = useCallback(
    () =>
      api.me().then(
        () => setStatus('in'),
        () => setStatus('out'),
      ),
    [],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    // one update for both: otherwise the home page sees "logged out" first and
    // sends the visitor to /welcome before the move to /login happens
    startTransition(() => {
      setStatus('out');
      navigate('/login');
    });
  }, [navigate]);

  // check once on page load whether the login cookie is still valid
  useEffect(() => {
    api.me().then(
      () => setStatus('in'),
      () => setStatus('out'),
    );
  }, []);

  // a protected API call failed with 401, so the session ran out
  useEffect(() => {
    const onExpired = () => {
      setStatus('out');
      navigate('/login?expired=1');
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onExpired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onExpired);
  }, [navigate]);

  return (
    <AuthContext.Provider value={{ status, refresh, logout }}>{children}</AuthContext.Provider>
  );
}

// Wrap pages that need a logged-in student.
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  // a logged-out visit to the home page shows what ClearTech is first
  if (status === 'out' && location.pathname === '/') return <Navigate to="/welcome" replace />;
  if (status === 'out') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
