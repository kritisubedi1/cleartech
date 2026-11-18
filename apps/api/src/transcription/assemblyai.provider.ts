import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { env } from '../config/env.js';
import { TranscriptionError } from './transcription-error.js';
import type {
  TranscriptionInput,
  TranscriptionProvider,
  TranscriptionResult,
} from './transcription.types.js';

function delay(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const finish = () => {
      signal.removeEventListener('abort', abort);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
  });
}

const jobSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['queued', 'processing', 'completed', 'error']),
  text: z.string().nullable().optional(),
  words: z
    .array(
      z.object({
        text: z.string().min(1),
        start: z.number().nonnegative(),
        end: z.number().nonnegative(),
        confidence: z.number().min(0).max(1).optional(),
      }),
    )
    .nullable()
    .optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
  audio_duration: z.number().nonnegative().nullable().optional(),
});

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs: number,
  ) {
    super(`AssemblyAI HTTP ${status}`); // Never propagate raw provider bodies / URLs.
  }
}

export interface AssemblyAiOptions {
  apiKey: string;
  model: string;
  requestTimeoutMs: number;
  timeoutMs: number;
  maxRetries: number;
  pollIntervalMs: number;
}

function optionsFromEnv(): AssemblyAiOptions {
  const e = env();
  return {
    apiKey: e.ASSEMBLYAI_API_KEY!,
    model: e.ASSEMBLYAI_SPEECH_MODEL,
    requestTimeoutMs: e.TRANSCRIPTION_REQUEST_TIMEOUT_MS,
    timeoutMs: e.TRANSCRIPTION_TIMEOUT_MS,
    maxRetries: e.TRANSCRIPTION_MAX_RETRIES,
    pollIntervalMs: e.TRANSCRIPTION_POLL_INTERVAL_MS,
  };
}

/** Calls the REST API directly, so we can set deadlines and retry based on the status code. */
export class AssemblyAiProvider implements TranscriptionProvider {
  constructor(
    private readonly options: AssemblyAiOptions = optionsFromEnv(),
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async transcribe(input: TranscriptionInput): Promise<TranscriptionResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    const signal = controller.signal;
    try {
      let id = input.jobId;
      if (!id) {
        if (!input.filePath)
          throw new TranscriptionError('AUDIO_UNAVAILABLE', 'No recording is available');
        const terms = [...new Set(input.keyTerms.map((t) => t.trim()).filter(Boolean))];
        const limit = this.options.model === 'universal-2' ? 200 : 1000;
        if (terms.length > limit || terms.some((t) => t.split(/\s+/).length > 6))
          throw new TranscriptionError(
            'TRANSCRIPTION_CONFIGURATION',
            'Key terms exceed model limits',
          );
        let audio: Buffer;
        try {
          audio = await readFile(input.filePath, { signal });
        } catch (e) {
          if (signal.aborted) throw e;
          throw new TranscriptionError('AUDIO_UNAVAILABLE', 'Cannot read the recording');
        }
        const upload = z.object({ upload_url: z.string().url() }).parse(
          await this.request(
            '/upload',
            {
              method: 'POST',
              body: new Uint8Array(audio),
              headers: { 'Content-Type': 'application/octet-stream' },
            },
            signal,
          ),
        );
        const submitted = jobSchema.parse(
          await this.request(
            '/transcript',
            {
              method: 'POST',
              body: JSON.stringify({
                audio_url: upload.upload_url,
                speech_models: [this.options.model],
                language_code: 'en',
                disfluencies: true,
                punctuate: true,
                format_text: false,
                ...(terms.length ? { keyterms_prompt: terms } : {}),
              }),
            },
            signal,
            true,
          ),
        );
        id = submitted.id;
        // save the job id before polling, even if the deadline just ran out, so it can be found later
        await input.onJob?.(id, this.options.model);
      }
      for (;;) {
        signal.throwIfAborted();
        let raw: unknown;
        try {
          raw = await this.request(`/transcript/${encodeURIComponent(id)}`, {}, signal);
        } catch (e) {
          if (e instanceof HttpError && e.status === 404)
            await input.onJob?.(null, this.options.model);
          throw e;
        }
        const t = jobSchema.parse(raw);
        if (t.id !== id)
          throw new TranscriptionError(
            'TRANSCRIPTION_INVALID_RESULT',
            'Unexpected provider job ID',
          );
        if (t.status === 'error') {
          await input.onJob?.(null, this.options.model);
          throw new TranscriptionError(
            'TRANSCRIPTION_REJECTED',
            'Provider could not transcribe this recording',
          );
        }
        if (t.status === 'completed') {
          if (
            !t.text?.trim() ||
            !t.words?.length ||
            t.words.some(
              (w, i, words) => w.end < w.start || (i > 0 && w.start < words[i - 1].start),
            )
          ) {
            await input.onJob?.(null, this.options.model);
            throw new TranscriptionError(
              'TRANSCRIPTION_INVALID_RESULT',
              'Transcript has no usable speech or word timings',
            );
          }
          return {
            providerJobId: t.id,
            text: t.text,
            words: t.words,
            confidence: t.confidence ?? null,
            durationMs: t.audio_duration == null ? null : Math.round(t.audio_duration * 1000),
          };
        }
        await delay(this.options.pollIntervalMs, signal);
      }
    } catch (e) {
      if (signal.aborted)
        throw new TranscriptionError('TRANSCRIPTION_TIMEOUT', 'Transcription deadline exceeded');
      if (e instanceof TranscriptionError) throw e;
      if (e instanceof HttpError) {
        const configuration = [400, 401, 403, 422].includes(e.status);
        throw new TranscriptionError(
          configuration ? 'TRANSCRIPTION_CONFIGURATION' : 'TRANSCRIPTION_UNAVAILABLE',
          e.message,
        );
      }
      if (e instanceof z.ZodError || e instanceof SyntaxError)
        throw new TranscriptionError('TRANSCRIPTION_INVALID_RESULT', 'Invalid provider response');
      throw e; // Persistence errors propagate to the pipeline.
    } finally {
      clearTimeout(timer);
    }
  }

  async deleteJob(jobId: string): Promise<void> {
    const controller = new AbortController();
    // Same overall deadline as a transcription, so retry backoff fits inside it.
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      // deleting twice is harmless, so a failed delete is retried like a GET
      await this.request(
        `/transcript/${encodeURIComponent(jobId)}`,
        { method: 'DELETE' },
        controller.signal,
      );
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return; // already deleted
      if (controller.signal.aborted)
        throw new TranscriptionError('TRANSCRIPTION_TIMEOUT', 'Delete request timed out');
      if (e instanceof HttpError)
        throw new TranscriptionError('TRANSCRIPTION_UNAVAILABLE', e.message);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  private async request(
    path: string,
    init: RequestInit,
    signal: AbortSignal,
    submission = false,
  ): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      const requestController = new AbortController();
      const timer = setTimeout(() => requestController.abort(), this.options.requestTimeoutMs);
      let failure: unknown;
      try {
        const response = await this.fetcher(`https://api.assemblyai.com/v2${path}`, {
          ...init,
          headers: {
            Authorization: this.options.apiKey,
            'Content-Type': 'application/json',
            ...init.headers,
          },
          signal: AbortSignal.any([signal, requestController.signal]),
        });
        if (!response.ok) {
          const retryAfter = response.headers.get('retry-after');
          const seconds = retryAfter === null ? NaN : Number(retryAfter);
          const ms = Number.isFinite(seconds)
            ? seconds * 1000
            : Math.max(0, Date.parse(retryAfter ?? '') - Date.now());
          await response.body?.cancel();
          throw new HttpError(response.status, Number.isFinite(ms) ? ms : 0);
        }
        return await response.json(); // Deadline includes reading the response body.
      } catch (e) {
        failure = e;
      } finally {
        clearTimeout(timer);
      }
      signal.throwIfAborted();
      const http = failure instanceof HttpError ? failure : null;
      // if a POST response gets lost, the paid job may already exist, so a new job is only
      // retried after a clear rate-limit answer. GETs and uploads are safe to retry.
      const transient = http
        ? http.status === 429 || (!submission && [408, 500, 502, 503, 504].includes(http.status))
        : !submission && (requestController.signal.aborted || failure instanceof TypeError);
      if (!transient || attempt >= this.options.maxRetries) {
        if (http || failure instanceof SyntaxError) throw failure;
        throw new TranscriptionError(
          requestController.signal.aborted ? 'TRANSCRIPTION_TIMEOUT' : 'TRANSCRIPTION_UNAVAILABLE',
          submission
            ? 'Submission response was lost; a provider job may exist'
            : 'Transcription request failed',
        );
      }
      const backoff = Math.max(
        http?.retryAfterMs ?? 0,
        Math.min(1000 * 2 ** attempt, 10000) + Math.floor(Math.random() * 250),
      );
      await delay(backoff, signal);
    }
  }
}
