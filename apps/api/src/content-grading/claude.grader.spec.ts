import { describe, expect, it, vi } from 'vitest';
import { ClaudeGrader, GRADER_MAX_TOKENS, parseGradeResponse } from './claude.grader.js';
import { GraderResponseError } from './grader-retry.js';
import type Anthropic from '@anthropic-ai/sdk';

// ClaudeGrader reads env() for the model name; same test defaults as the HTTP specs.
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';

/** Test helpers cast loosely, because we only need the fields parseGradeResponse reads. */
function message(content: unknown[], stop_reason = 'end_turn'): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-test',
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  } as Anthropic.Message;
}

const gradeJson = (criteria: unknown[]) => JSON.stringify({ criteria });
const goodText = gradeJson([
  { key: 'approach', pointsAwarded: 2, justification: 'ok', evidenceQuote: 'slow and fast' },
]);
// Sonnet 5.5 thinks first by default, so a real reply often starts with a thinking block
const thinking = { type: 'thinking', thinking: '', signature: 'sig' };

describe('parseGradeResponse', () => {
  it('reads the JSON grade from the text block, after any thinking blocks', () => {
    const { output } = parseGradeResponse(message([thinking, { type: 'text', text: goodText }]));
    expect(output.criteria).toHaveLength(1);
    expect(output.criteria[0].key).toBe('approach');
  });

  it('retries when there is no text or the text is not JSON', () => {
    for (const res of [
      message([thinking]),
      message([{ type: 'text', text: 'I think 2 points' }]),
    ]) {
      expect(() => parseGradeResponse(res)).toThrow(GraderResponseError);
      try {
        parseGradeResponse(res);
      } catch (e) {
        expect((e as GraderResponseError).retryable).toBe(true);
      }
    }
  });

  it('throws when the JSON does not match the grade schema', () => {
    const res = message([{ type: 'text', text: gradeJson([{ key: 'x' }]) }]);
    expect(() => parseGradeResponse(res)).toThrow(/invalid grade/);
  });

  it('fails without retrying on a refusal or a cut-off reply', () => {
    for (const reason of ['refusal', 'max_tokens']) {
      try {
        parseGradeResponse(message([{ type: 'text', text: '{"crit' }], reason));
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(GraderResponseError);
        expect((e as GraderResponseError).retryable).toBe(false);
      }
    }
  });
});

describe('ClaudeGrader', () => {
  const rubric = {
    questionPrompt: 'Detect a cycle',
    maxScore: 2,
    criteria: [
      {
        key: 'approach',
        description: 'd',
        points: 2,
        acceptablePhrasings: ['a', 'b'],
        commonMisconceptions: [],
      },
    ],
  };
  const good = message([thinking, { type: 'text', text: goodText }]);

  /** A fake Anthropic client whose messages.create returns or throws whatever we queue. */
  function fakeClient(...results: Array<Anthropic.Message | Error>) {
    const create = vi.fn(async (_req: unknown) => {
      const next = results.shift();
      if (next instanceof Error) throw next;
      return next;
    });
    return { client: { messages: { create } } as unknown as Anthropic, create };
  }

  it('sends a request Claude Sonnet 5.5 accepts: structured output, no forced tool, no temperature', async () => {
    const { client, create } = fakeClient(good);
    await new ClaudeGrader(client).grade({ rubric, transcript: 't' });
    const req = create.mock.calls[0][0] as Record<string, unknown>;
    expect(req).not.toHaveProperty('tool_choice');
    expect(req).not.toHaveProperty('tools');
    expect(req).not.toHaveProperty('temperature');
    expect(req.max_tokens).toBe(GRADER_MAX_TOKENS);
    expect(req.output_config).toMatchObject({ format: { type: 'json_schema' } });
  });

  it('retries when Claude returns a bad reply, then succeeds', async () => {
    const { client, create } = fakeClient(message([{ type: 'text', text: 'hmm' }]), good);
    const { output } = await new ClaudeGrader(client).grade({ rubric, transcript: 't' });
    expect(output.criteria[0].pointsAwarded).toBe(2);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('fails immediately on a wrong API key instead of retrying', async () => {
    const authError = Object.assign(new Error('invalid x-api-key'), { status: 401 });
    const { client, create } = fakeClient(authError, good);
    await expect(new ClaudeGrader(client).grade({ rubric, transcript: 't' })).rejects.toThrow(
      'invalid x-api-key',
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
});
