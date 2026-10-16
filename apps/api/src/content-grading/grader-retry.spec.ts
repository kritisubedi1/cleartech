import { describe, expect, it, vi } from 'vitest';
import {
  GraderResponseError,
  isRetryableGraderError,
  withGraderRetries,
  withTimeout,
} from './grader-retry.js';

describe('isRetryableGraderError', () => {
  it('retries GraderResponseError when retryable', () => {
    expect(isRetryableGraderError(new GraderResponseError('no tool', true))).toBe(true);
    expect(isRetryableGraderError(new GraderResponseError('fatal', false))).toBe(false);
  });

  it('retries rate limits, overload and timeouts', () => {
    expect(isRetryableGraderError({ status: 429, message: 'rate limit' })).toBe(true);
    expect(isRetryableGraderError({ status: 529, message: 'overloaded' })).toBe(true);
    expect(isRetryableGraderError({ name: 'AbortError' })).toBe(true);
    expect(isRetryableGraderError(new Error('grader request timed out after 60000ms'))).toBe(true);
  });

  it('retries missing tool / invalid schema messages', () => {
    expect(isRetryableGraderError(new Error('Grader did not call submit_grade'))).toBe(true);
    expect(isRetryableGraderError(new Error('ZodError: invalid'))).toBe(true);
  });

  it('does not retry unrelated errors', () => {
    expect(isRetryableGraderError(new Error('ANTHROPIC_API_KEY missing'))).toBe(false);
    expect(isRetryableGraderError({ status: 401, message: 'unauthorized' })).toBe(false);
  });
});

describe('withGraderRetries', () => {
  it('returns on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    await expect(withGraderRetries(fn, { sleep: async () => undefined })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries retryable failures then succeeds', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new GraderResponseError('Grader did not call submit_grade', true))
      .mockResolvedValueOnce({ score: 1 });
    const sleep = vi.fn().mockResolvedValue(undefined);
    await expect(withGraderRetries(fn, { sleep, baseDelayMs: 10 })).resolves.toEqual({ score: 1 });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(10);
  });

  it('stops after maxAttempts and rethrows', async () => {
    const fn = vi.fn().mockRejectedValue(new GraderResponseError('bad', true));
    await expect(withGraderRetries(fn, { maxAttempts: 3, sleep: async () => undefined })).rejects.toThrow('bad');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry non-retryable errors', async () => {
    const fn = vi.fn().mockRejectedValue(new GraderResponseError('auth failed', false));
    await expect(withGraderRetries(fn, { sleep: async () => undefined })).rejects.toThrow('auth failed');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('withTimeout', () => {
  it('resolves when the promise finishes in time', async () => {
    await expect(withTimeout(Promise.resolve(42), 1000)).resolves.toBe(42);
  });

  it('rejects with a retryable timeout error', async () => {
    const hang = new Promise<number>(() => undefined);
    await expect(withTimeout(hang, 20, 'test')).rejects.toMatchObject({
      message: expect.stringContaining('timed out'),
      retryable: true,
    });
  });
});
