import { describe, expect, it, vi } from 'vitest';
import { ClaudeGrader, parseGradeResponse } from './claude.grader.js';
import { GraderResponseError } from './grader-retry.js';
import type Anthropic from '@anthropic-ai/sdk';

// ClaudeGrader reads env() for the model name; same test defaults as the HTTP specs.
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

/** Test helpers cast loosely — we only need the fields parseGradeResponse reads. */
function message(content: unknown[]): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-test',
    content,
    stop_reason: 'tool_use',
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  } as Anthropic.Message;
}

describe('parseGradeResponse', () => {
  it('parses a valid submit_grade tool call', () => {
    const res = message([
      {
        type: 'tool_use',
        id: 'tool_1',
        name: 'submit_grade',
        input: {
          criteria: [
            { key: 'approach', pointsAwarded: 2, justification: 'ok', evidenceQuote: 'slow and fast' },
          ],
        },
      },
    ]);
    const { output } = parseGradeResponse(res);
    expect(output.criteria).toHaveLength(1);
    expect(output.criteria[0].key).toBe('approach');
  });

  it('throws a retryable error when submit_grade is missing', () => {
    const res = message([{ type: 'text', text: 'I decline to grade this.' }]);
    expect(() => parseGradeResponse(res)).toThrow(GraderResponseError);
    try {
      parseGradeResponse(res);
    } catch (e) {
      expect((e as GraderResponseError).retryable).toBe(true);
    }
  });

  it('throws when the tool payload fails schema validation', () => {
    const res = message([
      {
        type: 'tool_use',
        id: 'tool_1',
        name: 'submit_grade',
        input: { criteria: [{ key: 'x' }] }, // missing required fields
      },
    ]);
    expect(() => parseGradeResponse(res)).toThrow(/invalid submit_grade/);
  });
});

describe('ClaudeGrader retries', () => {
  const rubric = {
    questionPrompt: 'Detect a cycle',
    maxScore: 2,
    criteria: [
      { key: 'approach', description: 'd', points: 2, acceptablePhrasings: ['a', 'b'], commonMisconceptions: [] },
    ],
  };
  const good = message([
    {
      type: 'tool_use',
      id: 'tool_1',
      name: 'submit_grade',
      input: { criteria: [{ key: 'approach', pointsAwarded: 2, justification: 'ok', evidenceQuote: 'q' }] },
    },
  ]);

  /** A fake Anthropic client whose messages.create returns or throws whatever we queue. */
  function fakeClient(...results: Array<Anthropic.Message | Error>) {
    const create = vi.fn(async () => {
      const next = results.shift();
      if (next instanceof Error) throw next;
      return next;
    });
    return { client: { messages: { create } } as unknown as Anthropic, create };
  }

  it('retries when Claude returns a bad payload, then succeeds', async () => {
    const { client, create } = fakeClient(message([{ type: 'text', text: 'hmm' }]), good);
    const { output } = await new ClaudeGrader(client).grade({ rubric, transcript: 't' });
    expect(output.criteria[0].pointsAwarded).toBe(2);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('fails immediately on a wrong API key instead of retrying', async () => {
    const authError = Object.assign(new Error('invalid x-api-key'), { status: 401 });
    const { client, create } = fakeClient(authError, good);
    await expect(new ClaudeGrader(client).grade({ rubric, transcript: 't' })).rejects.toThrow('invalid x-api-key');
    expect(create).toHaveBeenCalledTimes(1);
  });
});
