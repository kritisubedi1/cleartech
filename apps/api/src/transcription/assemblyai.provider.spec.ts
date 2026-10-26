import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AssemblyAiProvider, type AssemblyAiOptions } from './assemblyai.provider.js';

const options: AssemblyAiOptions = {
  apiKey: 'test-only',
  model: 'universal-3-5-pro',
  requestTimeoutMs: 100,
  timeoutMs: 20000,
  maxRetries: 2,
  pollIntervalMs: 10,
};
const completed = {
  id: 'job-1',
  status: 'completed',
  text: 'um linked list',
  confidence: 0.9,
  audio_duration: 1.2,
  words: [
    { text: 'um', start: 0, end: 100, confidence: 0.8 },
    { text: 'linked', start: 200, end: 400 },
    { text: 'list', start: 500, end: 700 },
  ],
};
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });
const input = () => ({
  filePath: null,
  keyTerms: ['linked list'],
  jobId: 'job-1',
  onJob: vi.fn(async () => {}),
});

describe('AssemblyAI REST provider (mocked transport, no API credits)', () => {
  afterEach(() => vi.useRealTimers());

  it('uploads once, pins settings and persists the job before polling; preserves words', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ct-transcription-'));
    try {
      const filePath = join(dir, 'test.webm');
      await writeFile(filePath, 'test audio');
      let saved = false;
      const transport = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json({ upload_url: 'https://cdn.assemblyai.com/test' }))
        .mockResolvedValueOnce(json({ id: 'job-1', status: 'queued' }))
        .mockImplementationOnce(async () => {
          expect(saved).toBe(true);
          return json(completed);
        });
      const result = await new AssemblyAiProvider(options, transport).transcribe({
        filePath,
        keyTerms: ['linked list', 'linked list'],
        onJob: async (id, model) => {
          expect(id).toBe('job-1');
          expect(model).toBe(options.model);
          saved = true;
        },
      });
      expect(JSON.parse(transport.mock.calls[1][1]!.body as string)).toEqual({
        audio_url: 'https://cdn.assemblyai.com/test',
        speech_models: [options.model],
        language_code: 'en',
        disfluencies: true,
        punctuate: true,
        format_text: false,
        keyterms_prompt: ['linked list'],
      });
      expect(result).toEqual({
        providerJobId: 'job-1',
        text: completed.text,
        words: completed.words,
        confidence: 0.9,
        durationMs: 1200,
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  describe('deleteJob', () => {
    it('sends an authorized DELETE for the job', async () => {
      const transport = vi.fn<typeof fetch>().mockResolvedValue(json({ id: 'job-1' }));
      await new AssemblyAiProvider(options, transport).deleteJob('job-1');
      expect(transport).toHaveBeenCalledTimes(1);
      const [url, init] = transport.mock.calls[0];
      expect(url).toBe('https://api.assemblyai.com/v2/transcript/job-1');
      expect(init).toMatchObject({ method: 'DELETE', headers: { Authorization: 'test-only' } });
    });

    it('treats an already deleted job as done', async () => {
      const transport = vi.fn<typeof fetch>().mockResolvedValue(json({}, 404));
      await expect(new AssemblyAiProvider(options, transport).deleteJob('job-1')).resolves.toBe(
        undefined,
      );
    });

    it('retries a temporary server error', async () => {
      vi.useFakeTimers();
      const transport = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json({}, 503, { 'retry-after': '1' }))
        .mockResolvedValueOnce(json({ id: 'job-1' }));
      const done = new AssemblyAiProvider(options, transport).deleteJob('job-1');
      await vi.advanceTimersByTimeAsync(1500);
      await done;
      expect(transport).toHaveBeenCalledTimes(2);
    });

    it('reports a rejected delete without leaking the provider response', async () => {
      const transport = vi.fn<typeof fetch>().mockResolvedValue(json({ error: 'secret' }, 401));
      await expect(
        new AssemblyAiProvider(options, transport).deleteJob('job-1'),
      ).rejects.toMatchObject({
        code: 'TRANSCRIPTION_UNAVAILABLE',
        message: 'AssemblyAI HTTP 401',
      });
    });
  });

  it('resumes an existing job without uploading or submitting again', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json(completed));
    await new AssemblyAiProvider(options, transport).transcribe(input());
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][0]).toMatch(/\/transcript\/job-1$/);
  });

  it('does not submit a second paid job after a lost submission response', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ct-transcription-'));
    try {
      const filePath = join(dir, 'test.webm');
      await writeFile(filePath, 'test audio');
      const transport = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json({ upload_url: 'https://cdn.assemblyai.com/test' }))
        .mockRejectedValueOnce(new TypeError('fetch failed'));
      await expect(
        new AssemblyAiProvider(options, transport).transcribe({ filePath, keyTerms: [] }),
      ).rejects.toMatchObject({
        code: 'TRANSCRIPTION_UNAVAILABLE',
        message: 'Submission response was lost; a provider job may exist',
      });
      expect(transport).toHaveBeenCalledTimes(2);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('retries a temporary network error while polling the same job', async () => {
    vi.useFakeTimers();
    const transport = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('network failure'))
      .mockResolvedValueOnce(json(completed));
    const result = new AssemblyAiProvider(options, transport).transcribe(input());
    await vi.advanceTimersByTimeAsync(1500);
    expect((await result).providerJobId).toBe('job-1');
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('clears a deleted job so a subsequent admin retry can use retained audio', async () => {
    const data = input();
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json({}, 404));
    await expect(new AssemblyAiProvider(options, transport).transcribe(data)).rejects.toMatchObject(
      { code: 'TRANSCRIPTION_UNAVAILABLE' },
    );
    expect(data.onJob).toHaveBeenCalledWith(null, options.model);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it.each([429, 503])('retries a temporary HTTP %s polling failure', async (status) => {
    vi.useFakeTimers();
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json({ error: 'private provider detail' }, status, { 'retry-after': '2' }),
      )
      .mockResolvedValueOnce(json(completed));
    const result = new AssemblyAiProvider(options, transport).transcribe(input());
    await vi.advanceTimersByTimeAsync(1999);
    expect(transport).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await result).providerJobId).toBe('job-1');
  });

  it('caps retries and does not leak provider error text', async () => {
    vi.useFakeTimers();
    const transport = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => json({ error: 'secret-key' }, 503));
    const result = new AssemblyAiProvider(options, transport).transcribe(input());
    const checked = expect(result).rejects.toMatchObject({
      code: 'TRANSCRIPTION_UNAVAILABLE',
      message: 'AssemblyAI HTTP 503',
    });
    await vi.runAllTimersAsync();
    await checked;
    expect(transport).toHaveBeenCalledTimes(3);
  });

  it.each([400, 401, 403])('does not retry permanent HTTP %s errors', async (status) => {
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ error: 'secret-key' }, status));
    await expect(
      new AssemblyAiProvider(options, transport).transcribe(input()),
    ).rejects.toMatchObject({ code: 'TRANSCRIPTION_CONFIGURATION' });
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('aborts a stuck HTTP request and keeps the job for later recovery', async () => {
    vi.useFakeTimers();
    const transport = vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason), {
            once: true,
          });
        }),
    );
    const data = input();
    const result = new AssemblyAiProvider({ ...options, maxRetries: 0 }, transport).transcribe(
      data,
    );
    const checked = expect(result).rejects.toMatchObject({ code: 'TRANSCRIPTION_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(100);
    await checked;
    expect(data.onJob).not.toHaveBeenCalled();
    expect(transport.mock.calls[0][1]!.signal!.aborted).toBe(true);
  });

  it('bounds the total polling time even when requests keep succeeding', async () => {
    vi.useFakeTimers();
    const transport = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => json({ id: 'job-1', status: 'processing' }));
    const result = new AssemblyAiProvider({ ...options, timeoutMs: 35 }, transport).transcribe(
      input(),
    );
    const checked = expect(result).rejects.toMatchObject({ code: 'TRANSCRIPTION_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(35);
    await checked;
    const count = transport.mock.calls.length;
    await vi.advanceTimersByTimeAsync(100);
    expect(transport).toHaveBeenCalledTimes(count);
  });

  it('clears a terminal failed job, allowing a later explicit retry to resubmit', async () => {
    const data = input();
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ id: 'job-1', status: 'error', error: 'private URL' }));
    await expect(new AssemblyAiProvider(options, transport).transcribe(data)).rejects.toMatchObject(
      { code: 'TRANSCRIPTION_REJECTED' },
    );
    expect(data.onJob).toHaveBeenCalledWith(null, options.model);
  });

  it('rejects missing word timings instead of generating misleading delivery metrics', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json({ ...completed, words: [] }));
    await expect(
      new AssemblyAiProvider(options, transport).transcribe(input()),
    ).rejects.toMatchObject({ code: 'TRANSCRIPTION_INVALID_RESULT' });
  });
});
