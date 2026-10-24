import { describe, expect, it } from 'vitest';
import {
  classifyMicError,
  detectBrowser,
  micHelp,
  micSupportProblem,
  pickRecordingType,
  recordingExtension,
} from './microphone.ts';

const domError = (name: string) => Object.assign(new Error('x'), { name });

describe('micSupportProblem', () => {
  it('is fine on a secure page with the mic API', () => {
    expect(
      micSupportProblem({ isSecureContext: true, hasGetUserMedia: true, hasMediaRecorder: true }),
    ).toBeNull();
  });

  it('flags plain http pages', () => {
    expect(
      micSupportProblem({ isSecureContext: false, hasGetUserMedia: true, hasMediaRecorder: true }),
    ).toBe('insecure');
  });

  it('flags browsers that cannot record', () => {
    expect(
      micSupportProblem({ isSecureContext: true, hasGetUserMedia: true, hasMediaRecorder: false }),
    ).toBe('unsupported');
  });
});

describe('classifyMicError', () => {
  it.each([
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'no-device'],
    ['NotReadableError', 'busy'],
    ['SomethingElse', 'unknown'],
  ])('%s -> %s', (name, problem) => {
    expect(classifyMicError(domError(name))).toBe(problem);
  });

  it('handles values that are not errors', () => {
    expect(classifyMicError('nope')).toBe('unknown');
  });
});

describe('detectBrowser', () => {
  const ua = {
    chrome:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
    firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0',
    safari:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  };

  it.each(Object.entries(ua))('spots %s', (browser, agent) => {
    expect(detectBrowser(agent)).toBe(browser);
  });
});

describe('micHelp', () => {
  it('gives browser-specific steps when the mic is blocked', () => {
    expect(micHelp('denied', 'safari').steps[0]).toContain('Settings for This Website');
    expect(micHelp('denied', 'firefox').steps[0]).toContain('microphone icon');
  });

  it('has a title and at least one step for every problem', () => {
    for (const p of [
      'denied',
      'no-device',
      'busy',
      'insecure',
      'unsupported',
      'unknown',
    ] as const) {
      const help = micHelp(p, 'chrome');
      expect(help.title).not.toBe('');
      expect(help.steps.length).toBeGreaterThan(0);
    }
  });
});

describe('recording format', () => {
  it('uses mp4 when that is all the browser has (Safari)', () => {
    expect(pickRecordingType((t) => t === 'audio/mp4')).toBe('audio/mp4');
    expect(recordingExtension('audio/mp4')).toBe('m4a');
  });

  it('prefers webm when available', () => {
    expect(pickRecordingType(() => true)).toBe('audio/webm');
    expect(recordingExtension('audio/webm;codecs=opus')).toBe('webm');
  });

  it('lets the browser pick when nothing matches', () => {
    expect(pickRecordingType(() => false)).toBe('');
  });
});
