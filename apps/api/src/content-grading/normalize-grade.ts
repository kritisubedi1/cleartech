import type { GradeOutput, RubricForGrading } from './grading.types.js';

export interface NormalizedCriterion {
  key: string;
  pointsAwarded: number;
  justification: string;
  evidenceQuote: string | null;
}

/**
 * Never trust model output blindly:
 *  - every rubric criterion must be present (missing => 0 with a note)
 *  - unknown keys are dropped
 *  - points are clamped to [0, max] and snapped to 0.5 steps
 */
export function normalizeGrade(rubric: RubricForGrading, output: GradeOutput) {
  const byKey = new Map(output.criteria.map((c) => [c.key, c]));
  const criteria: NormalizedCriterion[] = rubric.criteria.map((rc) => {
    const got = byKey.get(rc.key);
    if (!got)
      return { key: rc.key, pointsAwarded: 0, justification: 'Grader returned no result for this criterion.', evidenceQuote: null };
    const raw = got.pointsAwarded;
    // NaN / Infinity must never leak into stored scores
    const finite = Number.isFinite(raw) ? raw : 0;
    const snapped = Math.round(finite * 2) / 2;
    return {
      key: rc.key,
      pointsAwarded: Math.min(Math.max(snapped, 0), rc.points),
      justification: got.justification || 'No justification provided.',
      evidenceQuote: got.evidenceQuote,
    };
  });
  const totalScore = criteria.reduce((s, c) => s + c.pointsAwarded, 0);
  return { criteria, totalScore, maxScore: rubric.maxScore };
}
