import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    // always use the fakes in tests, even if your .env has real keys
    env: { USE_FAKE_PROVIDERS: 'true', USE_FAKE_TRANSCRIPTION: 'true', USE_FAKE_GRADING: 'true' },
  },
});
