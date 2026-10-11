import { createContext, useContext } from 'react';

export type AuthStatus = 'loading' | 'in' | 'out';

export interface AuthState {
  status: AuthStatus;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
