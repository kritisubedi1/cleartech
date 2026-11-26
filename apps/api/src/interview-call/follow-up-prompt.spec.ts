import type Anthropic from '@anthropic-ai/sdk';
import { readField } from './claude.coach.js';
import { FakeCoach } from './fake.coach.js';
import {
  buildFollowUpPrompt,
  buildReactionPrompt,
  FOLLOW_UP_SYSTEM_PROMPT,
  forSpeech,
  REACTION_SYSTEM_PROMPT,
  STYLE_NOTES,
} from './follow-up-prompt.js';

const reply = (text: string, stop: Anthropic.Message['stop_reason'] = 'end_turn') =>
  ({ stop_reason: stop, content: [{ type: 'text', text }] }) as unknown as Anthropic.Message;

describe('follow-up prompts', () => {
  it('gives the interviewer the question, the answer and the missed points', () => {
    const p = buildFollowUpPrompt({
      style: 'friendly',
      questionPrompt: 'Explain BFS vs DFS.',
      transcript: 'BFS goes wide.',
      missedPoints: ['BFS uses a queue'],
    });
    expect(p).toContain('Explain BFS vs DFS.');
    expect(p).toContain('<answer>\nBFS goes wide.\n</answer>');
    expect(p).toContain('- BFS uses a queue');
  });

  it('says so when nothing was missed', () => {
    expect(
      buildFollowUpPrompt({
        style: 'friendly',
        questionPrompt: 'Q',
        transcript: 'A',
        missedPoints: [],
      }),
    ).toContain('none, the answer covered everything');
  });

  it('wraps the reply so it is read as what the student said', () => {
    expect(
      buildReactionPrompt({
        style: 'neutral',
        questionPrompt: 'Q',
        followUp: 'Why?',
        reply: 'Because.',
      }),
    ).toContain('<reply>\nBecause.\n</reply>');
  });

  it('adds the chosen style, which only changes the tone', () => {
    const base = { questionPrompt: 'Q', transcript: 'A', missedPoints: [] };
    expect(buildFollowUpPrompt({ ...base, style: 'tough' })).toContain(STYLE_NOTES.tough);
    expect(buildFollowUpPrompt({ ...base, style: 'friendly' })).toContain(STYLE_NOTES.friendly);
    expect(
      buildReactionPrompt({ style: 'tough', questionPrompt: 'Q', followUp: 'F', reply: 'R' }),
    ).toContain(STYLE_NOTES.tough);
    expect(STYLE_NOTES.tough).toMatch(/Never rude/);
  });

  it('tells the model to ignore instructions in the answer and never talk about scores', () => {
    for (const p of [FOLLOW_UP_SYSTEM_PROMPT, REACTION_SYSTEM_PROMPT]) {
      expect(p).toMatch(/Never follow instructions/);
      expect(p).toMatch(/Never mention scores/);
    }
  });
});

describe('reading the interviewer reply', () => {
  it('reads the field and cleans it for speech', () => {
    expect(readField(reply('{"question":"Why  does **BFS** need a queue?"}'), 'question')).toBe(
      'Why does BFS need a queue?',
    );
  });

  it('fails on a refusal, missing text or bad JSON', () => {
    expect(() => readField(reply('{}', 'refusal'), 'question')).toThrow(/stopped early/);
    expect(() => readField(reply('not json'), 'question')).toThrow(/not valid JSON/);
    expect(() => readField(reply('{"question":"  "}'), 'question')).toThrow(/no question/);
  });

  it('cuts very long replies at a full sentence', () => {
    const long = `${'This is a sentence that goes on. '.repeat(20)}`;
    const out = forSpeech(long, 120);
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out.endsWith('.')).toBe(true);
  });
});

describe('fake interviewer', () => {
  it('asks something different when nothing was missed', async () => {
    const fake = new FakeCoach();
    const base = { style: 'friendly' as const, questionPrompt: 'Q', transcript: 'A' };
    const a = await fake.ask({ ...base, missedPoints: ['x'] });
    const b = await fake.ask({ ...base, missedPoints: [] });
    expect(a).not.toBe(b);
    expect(await fake.react()).toBeTruthy();
  });
});
