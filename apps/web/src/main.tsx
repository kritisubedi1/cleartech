import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './index.css';
import { Layout } from './components/Layout.tsx';
import { AuthProvider, RequireAuth } from './lib/auth.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { ConsentPage } from './pages/ConsentPage.tsx';
import { SessionPage } from './pages/SessionPage.tsx';
import { SetupPage } from './pages/SetupPage.tsx';
import { SessionSummaryPage } from './pages/SessionSummaryPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { GraderPage } from './pages/GraderPage.tsx';
import { GradeAnswerPage } from './pages/GradeAnswerPage.tsx';
import { ResultsPage } from './pages/ResultsPage.tsx';
import { AdminOverviewPage } from './pages/AdminOverviewPage.tsx';
import { AdminParticipantsPage } from './pages/AdminParticipantsPage.tsx';
import { AdminQuestionsPage } from './pages/AdminQuestionsPage.tsx';
import { AdminExportsPage } from './pages/AdminExportsPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { HowScoringWorksPage } from './pages/HowScoringWorksPage.tsx';
import { YourDataPage } from './pages/YourDataPage.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="welcome" element={<LandingPage />} />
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
              path="setup"
              element={
                <RequireAuth>
                  <SetupPage />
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
              path="session/:sessionId/summary"
              element={
                <RequireAuth>
                  <SessionSummaryPage />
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
            {/* evaluators log in like students; the API only lets GRADER accounts in */}
            <Route
              path="results"
              element={
                <RequireAuth>
                  <ResultsPage />
                </RequireAuth>
              }
            />
            <Route
              path="grader"
              element={
                <RequireAuth>
                  <GraderPage />
                </RequireAuth>
              }
            />
            <Route
              path="grader/:answerId"
              element={
                <RequireAuth>
                  <GradeAnswerPage />
                </RequireAuth>
              }
            />
            <Route
              path="how-scoring-works"
              element={
                <RequireAuth>
                  <HowScoringWorksPage />
                </RequireAuth>
              }
            />
            <Route
              path="your-data"
              element={
                <RequireAuth>
                  <YourDataPage />
                </RequireAuth>
              }
            />
            <Route
              path="admin"
              element={
                <RequireAuth>
                  <AdminOverviewPage />
                </RequireAuth>
              }
            />
            <Route
              path="admin/participants"
              element={
                <RequireAuth>
                  <AdminParticipantsPage />
                </RequireAuth>
              }
            />
            <Route
              path="admin/questions"
              element={
                <RequireAuth>
                  <AdminQuestionsPage />
                </RequireAuth>
              }
            />
            <Route
              path="admin/exports"
              element={
                <RequireAuth>
                  <AdminExportsPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
