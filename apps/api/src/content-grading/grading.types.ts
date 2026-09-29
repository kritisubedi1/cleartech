import { z } from 'zod';

export interface RubricForGrading {
  questionPrompt: string;
  maxScore: number;
  criteria: Array<{
    key: string;
    description: string;
    points: number;
    acceptablePhrasings: string[];
    commonMisconceptions: string[];
  }>;
}

/** Shape the model must return (enforced via tool-use + zod). */
export const GradeOutputSchema = z.object({
  criteria: z.array(
    z.object({
      key: z.string(),
      pointsAwarded: z.number().min(0),
      justification: z.string(),
      evidenceQuote: z.string().nullable(),
    }),
  ),
});
export type GradeOutput = z.infer<typeof GradeOutputSchema>;

export interface ContentGrader {
  readonly modelName: string;
  grade(input: { rubric: RubricForGrading; transcript: string }): Promise<{ output: GradeOutput; raw: unknown }>;
}

export const CONTENT_GRADER = Symbol('CONTENT_GRADER');
