import { defineConfig, devices } from '@playwright/test';

// Browser tests for the main user flows (CT-25). The API is mocked inside the browser
// (e2e/mock-api.ts), so these tests need no database, no API keys and no network.
// The real API has its own end-to-end tests in apps/api/test.
const PORT = 4173;
// a second copy with the practice interview call switched on, for e2e/call.spec.ts
const CALL_PORT = 4174;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // test machines have no graphics card, so the 3D robot on the welcome and login pages is
    // drawn in software and can freeze the page for seconds. With reduced motion the app shows
    // the 2D robot instead, which is what these tests need anyway.
    reducedMotion: 'reduce',
    // a fake microphone that plays a tone, and no permission prompt
    permissions: ['microphone'],
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: 'call.spec.ts' },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: 'call.spec.ts' },
    {
      name: 'call-desktop',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${CALL_PORT}` },
      testMatch: 'call.spec.ts',
    },
    {
      name: 'call-phone',
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${CALL_PORT}` },
      testMatch: 'call.spec.ts',
    },
  ],
  webServer: [
    {
      // same-origin /api, like `npm run dev:web:share`, so the mock needs no CORS handling
      command: `npx vite --port ${PORT} --strictPort`,
      env: { VITE_API_URL: '/api' },
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `npx vite --port ${CALL_PORT} --strictPort`,
      env: { VITE_API_URL: '/api', VITE_INTERVIEW_CALL: 'on' },
      url: `http://localhost:${CALL_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
