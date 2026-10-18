/**
 * Retries for Claude grading, split into two layers so they never stack:
 *
 *  - Transport problems (rate limits, overload, 5xx, network errors, timeouts) are retried by
 *    the Anthropic SDK itself (`maxRetries` and `timeout` on the client). The SDK backs off
 *    properly, honours `retry-after`, and cancels a request when it times out.
 *  - Bad model output (no tool call, wrong tool, payload that fails the schema) is retried
 *    here, because the SDK sees those as successful responses.
 *
 * Anything else, such as a wrong API key or model name (400/401/403/404), fails straight away
 * so the answer is marked FAILED without wasted calls.
 */

export const GRADER_MAX_ATTEMPTS = 3;
export const GRADER_TIMEOUT_MS = 60_000;
export const GRADER_SDK_MAX_RETRIES = 2;
export const GRADER_RETRY_BASE_DELAY_MS = 500;

export class GraderResponseError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable = true) {
    super(message);
    this.name = 'GraderResponseError';
    this.retryable = retryable;
  }
}

/** Only bad model output is retried at this layer; transport errors are the SDK's job. */
export function isRetryableGraderError(err: unknown): boolean {
  return err instanceof GraderResponseError && err.retryable;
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
