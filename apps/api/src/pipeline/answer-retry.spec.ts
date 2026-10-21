import { studentCanRetry, type RetryCheck } from './answer-retry.service.js';

const NOW = new Date('2026-10-21T12:00:00Z');
const failed = (over: Partial<RetryCheck> = {}): RetryCheck => ({
  status: 'FAILED',
  errorCode: 'TRANSCRIPTION_TIMEOUT',
  transcriptionJobId: null,
  audioPath: 'a.webm',
  audioExpiresAt: new Date('2026-10-22T12:00:00Z'),
  hasTranscript: false,
  ...over,
});

describe('studentCanRetry', () => {
  it('allows a temporary failure while the recording is still saved', () => {
    expect(studentCanRetry(failed(), NOW)).toBe(true);
  });

  it('allows it when the transcript or provider job is saved, even without audio', () => {
    expect(studentCanRetry(failed({ audioPath: null, hasTranscript: true }), NOW)).toBe(true);
    expect(studentCanRetry(failed({ audioPath: null, transcriptionJobId: 'job-1' }), NOW)).toBe(
      true,
    );
  });

  it('hides "Try again" once the recording has expired or been deleted', () => {
    expect(studentCanRetry(failed({ audioExpiresAt: new Date('2026-10-20T00:00:00Z') }), NOW)).toBe(
      false,
    );
    expect(studentCanRetry(failed({ audioPath: null }), NOW)).toBe(false);
  });

  it('never allows it for failures that need a new recording', () => {
    for (const errorCode of ['TRANSCRIPTION_REJECTED', 'AUDIO_UNAVAILABLE', null])
      expect(studentCanRetry(failed({ errorCode }), NOW)).toBe(false);
  });

  it('never allows it for answers that did not fail', () => {
    expect(studentCanRetry(failed({ status: 'COMPLETE' }), NOW)).toBe(false);
  });
});
