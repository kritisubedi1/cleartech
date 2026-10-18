import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    testTimeout: 30000,
    // Startup recovery assumes one API instance per database, including in CI.
    fileParallelism: false,
    // Never let a developer's real-provider .env cause paid calls during tests.
    env: { USE_FAKE_PROVIDERS: 'true', USE_FAKE_TRANSCRIPTION: 'true', USE_FAKE_GRADING: 'true' },
  },
});
