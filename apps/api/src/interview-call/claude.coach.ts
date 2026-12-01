import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import {
  buildFollowUpPrompt,
  buildReactionPrompt,
  buildResumeChatPrompt,
  buildResumeFeedbackPrompt,
  buildResumePrompt,
  FOLLOW_UP_OUTPUT_SCHEMA,
  FOLLOW_UP_SYSTEM_PROMPT,
  forSpeech,
  REACTION_OUTPUT_SCHEMA,
  REACTION_SYSTEM_PROMPT,
  RESUME_CHAT_OUTPUT_SCHEMA,
  RESUME_CHAT_SYSTEM_PROMPT,
  RESUME_FEEDBACK_OUTPUT_SCHEMA,
  RESUME_FEEDBACK_SYSTEM_PROMPT,
  RESUME_OUTPUT_SCHEMA,
  RESUME_SYSTEM_PROMPT,
  withoutOpener,
} from './follow-up-prompt.js';
import type {
  FollowUpCoach,
  FollowUpInput,
  ReactionInput,
  ResumeChatInput,
  ResumeChatResult,
  ResumeFeedbackInput,
  ResumeFeedbackResult,
  ResumeInput,
  ResumeQuestion,
} from './follow-up.types.js';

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

function readJson(res: Anthropic.Message): Record<string, unknown> {
  if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens')
    throw new FollowUpError(`The interviewer reply stopped early (${res.stop_reason})`);
  const text = res.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new FollowUpError('The interviewer reply had no text');
  try {
    return JSON.parse(text.text) as Record<string, unknown>;
  } catch {
    throw new FollowUpError('The interviewer reply was not valid JSON');
  }
}

/** Reads the resume questions and their anchors. */
export function readQuestions(res: Anthropic.Message): ResumeQuestion[] {
  const value = readJson(res).questions;
  const questions = (Array.isArray(value) ? value : [])
    .filter(
      (q): q is ResumeQuestion =>
        !!q &&
        typeof (q as ResumeQuestion).question === 'string' &&
        typeof (q as ResumeQuestion).anchor === 'string' &&
        (q as ResumeQuestion).question.trim().length > 0,
    )
    .map((q) => ({ question: withoutOpener(forSpeech(q.question)), anchor: q.anchor.trim() }));
  if (!questions.length) throw new FollowUpError('The interviewer reply had no questions');
  return questions;
}

/** Reads a reaction and an optional follow-up. */
export function readChat(res: Anthropic.Message): ResumeChatResult {
  const json = readJson(res);
  if (typeof json.reaction !== 'string' || !json.reaction.trim())
    throw new FollowUpError('The interviewer reply had no reaction');
  const followUp = typeof json.followUp === 'string' ? json.followUp.trim() : '';
  return {
    reaction: forSpeech(json.reaction),
    followUp: followUp ? withoutOpener(forSpeech(followUp)) : null,
  };
}

/** Reads the feedback. Needs one entry per question. */
export function readFeedback(res: Anthropic.Message, count: number): ResumeFeedbackResult {
  const json = readJson(res);
  const items = Array.isArray(json.items) ? json.items : [];
  const clean = (v: unknown) => (typeof v === 'string' ? forSpeech(v, 400) : '');
  const out = items.slice(0, count).map((i) => ({
    strength: clean((i as Record<string, unknown>)?.strength),
    improve: clean((i as Record<string, unknown>)?.improve),
  }));
  const overall = clean(json.overall);
  if (out.length !== count || out.some((i) => !i.strength || !i.improve) || !overall)
    throw new FollowUpError('The feedback was incomplete');
  return { items: out, overall };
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
    return withoutOpener(readField(res, 'question'));
  }

  async askAboutResume(input: ResumeInput): Promise<ResumeQuestion[]> {
    const res = await this.client.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: MAX_TOKENS,
      system: RESUME_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildResumePrompt(input) }],
      // these need to be exactly right, so a bit more effort
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: RESUME_OUTPUT_SCHEMA },
      },
    });
    return readQuestions(res);
  }

  async converse(input: ResumeChatInput): Promise<ResumeChatResult> {
    const res = await this.client.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: MAX_TOKENS,
      system: RESUME_CHAT_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildResumeChatPrompt(input) }],
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: RESUME_CHAT_OUTPUT_SCHEMA },
      },
    });
    const out = readChat(res);
    return input.canFollowUp ? out : { ...out, followUp: null };
  }

  async resumeFeedback(input: ResumeFeedbackInput): Promise<ResumeFeedbackResult> {
    const res = await this.client.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: 4000,
      system: RESUME_FEEDBACK_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildResumeFeedbackPrompt(input) }],
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: RESUME_FEEDBACK_OUTPUT_SCHEMA },
      },
    });
    return readFeedback(res, input.items.length);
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
