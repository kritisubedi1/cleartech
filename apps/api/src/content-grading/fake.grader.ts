import { ContentGrader, RubricForGrading } from './grading.types.js';

/**
 * Fake grader for local development and CI, so no API calls are made. A criterion gets its
 * points when the first two words of any accepted phrasing are in the transcript.
 * Never used in the pilot.
 */
export class FakeGrader implements ContentGrader {
  readonly modelName = 'fake-keyword-grader';

  async grade({ rubric, transcript }: { rubric: RubricForGrading; transcript: string }) {
    const t = transcript.toLowerCase();
    const output = {
      criteria: rubric.criteria.map((c) => {
        const hit = c.acceptablePhrasings.find((p) =>
          t.includes(p.toLowerCase().split(/\s+/).slice(0, 2).join(' ')),
        );
        return {
          key: c.key,
          pointsAwarded: hit ? c.points : 0,
          justification: hit ? `Matched phrasing "${hit}" (fake grader).` : 'No matching phrasing (fake grader).',
          evidenceQuote: null,
        };
      }),
    };
    return { output, raw: { fake: true } };
  }
}
