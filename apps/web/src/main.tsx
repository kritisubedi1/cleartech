import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { Layout } from './components/Layout.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { SessionPage } from './pages/SessionPage.tsx';
import { ReportPage } from './pages/ReportPage.tsx';
import { GraderPage } from './pages/GraderPage.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="session/:sessionId" element={<SessionPage />} />
          <Route path="report/:answerId" element={<ReportPage />} />
          <Route path="grader" element={<GraderPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
