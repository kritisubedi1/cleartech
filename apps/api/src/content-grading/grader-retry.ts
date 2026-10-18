/**
 * Application-level retries for Claude grading.
 * The Anthropic SDK already retries some network / rate-limit errors (maxRetries).
 * This layer also retries bad model output (no tool call, schema parse failure)
 * and request timeouts, with a hard attempt limit so the answer can go FAILED.
 */

export const GRADER_MAX_ATTEMPTS = 3;
export const GRADER_TIMEOUT_MS = 60_000;
export const GRADER_RETRY_BASE_DELAY_MS = 500;

export class GraderResponseError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable = true) {
    super(message);
    this.name = 'GraderResponseError';
    this.retryable = retryable;
  }
}

export function isRetryableGraderError(err: unknown): boolean {
  if (err instanceof GraderResponseError) return err.retryable;

  if (err && typeof err === 'object') {
    const e = err as { status?: number; statusCode?: number; name?: string; message?: string; code?: string };
    const status = e.status ?? e.statusCode;
    if (status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 529)
      return true;
    if (e.name === 'AbortError' || e.code === 'ETIMEDOUT' || e.code === 'ECONNRESET') return true;
    if (typeof e.message === 'string') {
      if (/timed out|timeout|rate.?limit|overloaded|529|ECONNRESET/i.test(e.message)) return true;
      // Zod / schema failures from a bad tool payload are worth one more try
      if (/did not call submit_grade|invalid|parse|ZodError/i.test(e.message)) return true;
    }
  }
  return false;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Runs `fn` up to `maxAttempts` times. Retries only when `isRetryableGraderError` says so.
 * Delay grows linearly: base, 2*base, 3*base, …
 */
export async function withGraderRetries<T>(
  fn: () => Promise<T>,
  opts: {
    maxAttempts?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? GRADER_MAX_ATTEMPTS;
  const baseDelayMs = opts.baseDelayMs ?? GRADER_RETRY_BASE_DELAY_MS;
  const sleep = opts.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const canRetry = attempt < maxAttempts && isRetryableGraderError(err);
      if (!canRetry) throw err;
      await sleep(baseDelayMs * attempt);
    }
  }
  throw lastError;
}

/** Rejects if `promise` does not settle within `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, label = 'grader request'): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new GraderResponseError(`${label} timed out after ${ms}ms`, true)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
