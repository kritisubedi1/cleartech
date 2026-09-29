import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import { buildGradingUserPrompt, GRADING_SYSTEM_PROMPT, SUBMIT_GRADE_TOOL } from './grading-prompt.js';
import { ContentGrader, GradeOutputSchema, RubricForGrading } from './grading.types.js';

export class ClaudeGrader implements ContentGrader {
  private readonly client = new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 3 });
  readonly modelName = env().ANTHROPIC_MODEL;

  async grade({ rubric, transcript }: { rubric: RubricForGrading; transcript: string }) {
    const res = await this.client.messages.create({
      model: this.modelName,
      max_tokens: 2000,
      temperature: 0, // reproducibility matters more than creativity for grading
      system: GRADING_SYSTEM_PROMPT,
      tools: [SUBMIT_GRADE_TOOL],
      tool_choice: { type: 'tool', name: SUBMIT_GRADE_TOOL.name },
      messages: [{ role: 'user', content: buildGradingUserPrompt(rubric, transcript) }],
    });
    const toolUse = res.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') throw new Error('Grader did not call submit_grade');
    return { output: GradeOutputSchema.parse(toolUse.input), raw: res };
  }
}
