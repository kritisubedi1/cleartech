import { describe, expect, it, vi } from 'vitest';
import {
  GraderResponseError,
  isRetryableGraderError,
  withGraderRetries,
} from './grader-retry.js';

describe('isRetryableGraderError', () => {
  it('retries GraderResponseError when retryable', () => {
    expect(isRetryableGraderError(new GraderResponseError('no tool', true))).toBe(true);
    expect(isRetryableGraderError(new GraderResponseError('fatal', false))).toBe(false);
  });

  it('leaves rate limits, overload and timeouts to the SDK', () => {
    expect(isRetryableGraderError({ status: 429, message: 'rate limit' })).toBe(false);
    expect(isRetryableGraderError({ status: 529, message: 'overloaded' })).toBe(false);
    expect(isRetryableGraderError({ name: 'AbortError' })).toBe(false);
  });

  it('never retries setup mistakes such as a bad key or model name', () => {
    expect(isRetryableGraderError({ status: 400, message: 'invalid model' })).toBe(false);
    expect(isRetryableGraderError({ status: 401, message: 'invalid x-api-key' })).toBe(false);
    expect(isRetryableGraderError({ status: 403, message: 'forbidden' })).toBe(false);
    expect(isRetryableGraderError({ status: 404, message: 'model not found' })).toBe(false);
    expect(isRetryableGraderError(new Error('ANTHROPIC_API_KEY missing'))).toBe(false);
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
