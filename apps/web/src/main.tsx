import { lazy, StrictMode } from 'react';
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
import { ResumeInterviewPage } from './pages/ResumeInterviewPage.tsx';
import { SetupPage } from './pages/SetupPage.tsx';
import { SessionSummaryPage } from './pages/SessionSummaryPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';

// Pages most students never open (or open later) are loaded only when visited, so the first
// load stays small. Evaluator and admin screens never reach a student's browser at all.
const page = <K extends string>(name: K, load: () => Promise<Record<K, React.ComponentType>>) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const ProgressPage = page('ProgressPage', () => import('./pages/ProgressPage.tsx'));
const GraderPage = page('GraderPage', () => import('./pages/GraderPage.tsx'));
const GradeAnswerPage = page('GradeAnswerPage', () => import('./pages/GradeAnswerPage.tsx'));
const ResultsPage = page('ResultsPage', () => import('./pages/ResultsPage.tsx'));
const AdminOverviewPage = page('AdminOverviewPage', () => import('./pages/AdminOverviewPage.tsx'));
const AdminParticipantsPage = page(
  'AdminParticipantsPage',
  () => import('./pages/AdminParticipantsPage.tsx'),
);
const AdminQuestionsPage = page(
  'AdminQuestionsPage',
  () => import('./pages/AdminQuestionsPage.tsx'),
);
const AdminExportsPage = page('AdminExportsPage', () => import('./pages/AdminExportsPage.tsx'));
const HowScoringWorksPage = page(
  'HowScoringWorksPage',
  () => import('./pages/HowScoringWorksPage.tsx'),
);
const YourDataPage = page('YourDataPage', () => import('./pages/YourDataPage.tsx'));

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
              path="progress"
              element={
                <RequireAuth>
                  <ProgressPage />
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
              path="resume-interview"
              element={
                <RequireAuth>
                  <ResumeInterviewPage />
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
