import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import {
  buildFollowUpPrompt,
  buildReactionPrompt,
  FOLLOW_UP_OUTPUT_SCHEMA,
  FOLLOW_UP_SYSTEM_PROMPT,
  forSpeech,
  REACTION_OUTPUT_SCHEMA,
  REACTION_SYSTEM_PROMPT,
} from './follow-up-prompt.js';
import type { FollowUpCoach, FollowUpInput, ReactionInput } from './follow-up.types.js';

// short replies, so keep the call quick. the student is waiting on the call screen
const MAX_TOKENS = 2000;
const TIMEOUT_MS = 30_000;

export class FollowUpError extends Error {}

/** Reads one string field from a structured-output reply. */
export function readField(res: Anthropic.Message, field: 'question' | 'reaction'): string {
  if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens')
    throw new FollowUpError(`The interviewer reply stopped early (${res.stop_reason})`);
  const text = res.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new FollowUpError('The interviewer reply had no text');
  let value: unknown;
  try {
    value = (JSON.parse(text.text) as Record<string, unknown>)[field];
  } catch {
    throw new FollowUpError('The interviewer reply was not valid JSON');
  }
  if (typeof value !== 'string' || !value.trim())
    throw new FollowUpError(`The interviewer reply had no ${field}`);
  return forSpeech(value);
}

export class ClaudeCoach implements FollowUpCoach {
  private readonly client: Anthropic;

  constructor(client?: Anthropic) {
    this.client =
      client ??
      new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 2, timeout: TIMEOUT_MS });
  }

  async ask(input: FollowUpInput): Promise<string> {
    const res = await this.client.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: MAX_TOKENS,
      system: FOLLOW_UP_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildFollowUpPrompt(input) }],
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: FOLLOW_UP_OUTPUT_SCHEMA },
      },
    });
    return readField(res, 'question');
  }

  async react(input: ReactionInput): Promise<string> {
    const res = await this.client.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: MAX_TOKENS,
      system: REACTION_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildReactionPrompt(input) }],
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: REACTION_OUTPUT_SCHEMA },
      },
    });
    return readField(res, 'reaction');
  }
}
