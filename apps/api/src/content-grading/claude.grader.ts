import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import {
  buildGradingUserPrompt,
  GRADE_OUTPUT_SCHEMA,
  GRADING_SYSTEM_PROMPT,
} from './grading-prompt.js';
import {
  GRADER_SDK_MAX_RETRIES,
  GRADER_TIMEOUT_MS,
  GraderResponseError,
  withGraderRetries,
} from './grader-retry.js';
import { ContentGrader, GradeOutputSchema, RubricForGrading } from './grading.types.js';

/**
 * Room for adaptive thinking plus the JSON grade. Sonnet 5.5 thinks before answering by
 * default and thinking counts toward max_tokens, so the old 2000 could cut the grade off.
 */
export const GRADER_MAX_TOKENS = 8000;
/** How hard the model thinks. Medium keeps grading careful without paying for deep reasoning. */
export const GRADER_EFFORT = 'medium' as const;

/** Reads and validates the JSON grade from a Messages API response. */
export function parseGradeResponse(res: Anthropic.Message) {
  // These two won't change on a retry, so fail straight away with a clear reason
  if (res.stop_reason === 'refusal')
    throw new GraderResponseError('Claude declined to grade this answer', false);
  if (res.stop_reason === 'max_tokens')
    throw new GraderResponseError(`Grade was cut off at max_tokens (${GRADER_MAX_TOKENS})`, false);

  // the reply can start with thinking blocks, so find the text block by type
  const text = res.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new GraderResponseError('Grader returned no text', true);

  let json: unknown;
  try {
    json = JSON.parse(text.text);
  } catch {
    throw new GraderResponseError('Grader returned text that is not valid JSON', true);
  }
  const parsed = GradeOutputSchema.safeParse(json);
  if (!parsed.success) {
    throw new GraderResponseError(
      `Grader returned an invalid grade: ${parsed.error.message}`,
      true,
    );
  }
  return { output: parsed.data, raw: res };
}

export class ClaudeGrader implements ContentGrader {
  private readonly client: Anthropic;
  readonly modelName = env().ANTHROPIC_MODEL;

  constructor(client?: Anthropic) {
    this.client =
      client ??
      new Anthropic({
        apiKey: env().ANTHROPIC_API_KEY,
        // The SDK retries rate limits, overload and network errors with proper backoff,
        // and cancels a request that runs past the timeout. See grader-retry.ts.
        maxRetries: GRADER_SDK_MAX_RETRIES,
        timeout: GRADER_TIMEOUT_MS,
      });
  }

  async grade({ rubric, transcript }: { rubric: RubricForGrading; transcript: string }) {
    return withGraderRetries(() => this.gradeOnce({ rubric, transcript }));
  }

  private async gradeOnce({
    rubric,
    transcript,
  }: {
    rubric: RubricForGrading;
    transcript: string;
  }) {
    // Claude Sonnet 5.5 rejects forced tool_choice and sampling settings such as
    // temperature (both return 400). Structured outputs are the supported way to get a
    // reply that always matches our schema. See docs/decisions/0005-grader-prompt-v1.md.
    const res = await this.client.messages.create({
      model: this.modelName,
      max_tokens: GRADER_MAX_TOKENS,
      system: GRADING_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildGradingUserPrompt(rubric, transcript) }],
      output_config: {
        effort: GRADER_EFFORT,
        format: { type: 'json_schema', schema: GRADE_OUTPUT_SCHEMA },
      },
    });

    return parseGradeResponse(res);
  }
}
