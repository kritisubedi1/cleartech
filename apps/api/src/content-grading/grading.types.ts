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

/** What the model has to return. Structured outputs and zod both check it. */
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
