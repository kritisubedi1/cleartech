import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import { buildGradingUserPrompt, GRADING_SYSTEM_PROMPT, SUBMIT_GRADE_TOOL } from './grading-prompt.js';
import {
  GRADER_TIMEOUT_MS,
  GraderResponseError,
  withGraderRetries,
  withTimeout,
} from './grader-retry.js';
import { ContentGrader, GradeOutputSchema, RubricForGrading } from './grading.types.js';

/** Pulls and validates the submit_grade tool payload from a Messages API response. */
export function parseGradeResponse(res: Anthropic.Message) {
  const refusal = res.content.find((b) => b.type === 'text' && /cannot|refuse|won't grade/i.test(b.text));
  if (refusal && refusal.type === 'text' && !res.content.some((b) => b.type === 'tool_use')) {
    throw new GraderResponseError(`Grader refused: ${refusal.text.slice(0, 200)}`, true);
  }

  const toolUse = res.content.find((b) => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new GraderResponseError('Grader did not call submit_grade', true);
  }
  if (toolUse.name !== SUBMIT_GRADE_TOOL.name) {
    throw new GraderResponseError(`Grader called unexpected tool "${toolUse.name}"`, true);
  }

  const parsed = GradeOutputSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    throw new GraderResponseError(`Grader returned invalid submit_grade payload: ${parsed.error.message}`, true);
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
        // SDK-level retries for transient HTTP / rate limits
        maxRetries: 3,
      });
  }

  async grade({ rubric, transcript }: { rubric: RubricForGrading; transcript: string }) {
    return withGraderRetries(() => this.gradeOnce({ rubric, transcript }));
  }

  private async gradeOnce({ rubric, transcript }: { rubric: RubricForGrading; transcript: string }) {
    const create = this.client.messages.create({
      model: this.modelName,
      max_tokens: 2000,
      temperature: 0, // reproducibility matters more than creativity for grading
      system: GRADING_SYSTEM_PROMPT,
      tools: [SUBMIT_GRADE_TOOL],
      tool_choice: { type: 'tool', name: SUBMIT_GRADE_TOOL.name },
      messages: [{ role: 'user', content: buildGradingUserPrompt(rubric, transcript) }],
    });

    const res = await withTimeout(create, GRADER_TIMEOUT_MS);
    return parseGradeResponse(res);
  }
}
