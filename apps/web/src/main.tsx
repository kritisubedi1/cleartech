import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './index.css';
import { Layout } from './components/Layout.tsx';
import { AuthProvider, RequireAuth } from './lib/auth.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { ConsentPage } from './pages/ConsentPage.tsx';
import { SessionPage } from './pages/SessionPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { GraderPage } from './pages/GraderPage.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="login" element={<LoginPage />} />
            <Route
              path="consent"
              element={
                <RequireAuth>
                  <ConsentPage />
                </RequireAuth>
              }
            />
            <Route
              index
              element={
                <RequireAuth>
                  <HomePage />
                </RequireAuth>
              }
            />
            <Route
              path="session/:sessionId"
              element={
                <RequireAuth>
                  <SessionPage />
                </RequireAuth>
              }
            />
            <Route
              path="report/:answerId"
              element={
                <RequireAuth>
                  <ReportPage />
                </RequireAuth>
              }
            />
            {/* graders use the admin token, not student login */}
            <Route path="grader" element={<GraderPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
