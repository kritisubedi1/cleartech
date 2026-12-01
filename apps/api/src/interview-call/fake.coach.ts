import type {
  FollowUpCoach,
  FollowUpInput,
  ResumeChatInput,
  ResumeChatResult,
  ResumeFeedbackInput,
  ResumeFeedbackResult,
  ResumeInput,
  ResumeQuestion,
} from './follow-up.types.js';

/** Fixed lines for local development and CI, so the call works without an API key. */
export class FakeCoach implements FollowUpCoach {
  async ask({ missedPoints }: FollowUpInput): Promise<string> {
    return missedPoints.length
      ? 'Could you tell me a bit more about one part you only touched on?'
      : 'What would change if the input were a lot bigger?';
  }

  /** Builds questions from the resume lines so they pass the same checks. */
  async askAboutResume({ resume }: ResumeInput): Promise<ResumeQuestion[]> {
    return resume
      .split('\n')
      .map((l) => l.replace(/^[^:]*:\s*/, '').trim())
      .filter((l) => l.split(' ').length >= 3 && !l.includes('['))
      .slice(0, 3)
      .map((l) => {
        const anchor = l.split(' ').slice(0, 3).join(' ');
        return { anchor, question: `Tell me about ${anchor}. How did you build it, and why?` };
      });
  }

  async converse({ turns, canFollowUp }: ResumeChatInput): Promise<ResumeChatResult> {
    return {
      reaction: 'Thanks, that gives me a clear picture.',
      followUp:
        canFollowUp && turns.length === 1
          ? 'What would you do differently if you built it again?'
          : null,
    };
  }

  async resumeFeedback({ items }: ResumeFeedbackInput): Promise<ResumeFeedbackResult> {
    return {
      items: items.map(() => ({
        strength: 'You named the tools you used and what the project did.',
        improve: 'Add one number about the result, like how many users or how much faster.',
      })),
      overall:
        'Your answers were clear. Next time, end each one with the result and what you learned.',
    };
  }

  async react(): Promise<string> {
    return 'Thanks, that helps. Good thinking.';
  }
}
