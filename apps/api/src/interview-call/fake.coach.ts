import type { FollowUpCoach, FollowUpInput } from './follow-up.types.js';

/** Fixed lines for local development and CI, so the call works without an API key. */
export class FakeCoach implements FollowUpCoach {
  async ask({ missedPoints }: FollowUpInput): Promise<string> {
    return missedPoints.length
      ? 'Thanks. Before we move on, could you tell me a bit more about one part you only touched on?'
      : 'Nice answer. What would change if the input were a lot bigger?';
  }

  async react(): Promise<string> {
    return 'Thanks, that helps. Good thinking.';
  }
}
