import { describe, expect, it } from 'vitest';
import { parseGradeResponse } from './claude.grader.js';
import { GraderResponseError } from './grader-retry.js';
import type Anthropic from '@anthropic-ai/sdk';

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
