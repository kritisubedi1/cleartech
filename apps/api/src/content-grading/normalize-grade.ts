import { pointsMismatch } from './grade-mismatch.js';
import type { GradeOutput, RubricForGrading } from './grading.types.js';

export interface NormalizedCriterion {
  key: string;
  pointsAwarded: number;
  justification: string;
  evidenceQuote: string | null;
  /** true when the points and the justification disagree (#88) */
  needsReview: boolean;
}

/**
 * Don't take the model's output as it is:
 *  - every rubric criterion must be present (missing => 0 with a note)
 *  - unknown keys are dropped
 *  - points are clamped to [0, max] and snapped to 0.5 steps
 *  - criteria whose points disagree with the justification are marked needsReview (#88)
 */
export function normalizeGrade(rubric: RubricForGrading, output: GradeOutput) {
  const byKey = new Map(output.criteria.map((c) => [c.key, c]));
  const criteria: NormalizedCriterion[] = rubric.criteria.map((rc) => {
    const got = byKey.get(rc.key);
    if (!got)
      return { key: rc.key, pointsAwarded: 0, justification: 'Grader returned no result for this criterion.', evidenceQuote: null, needsReview: false };
    const raw = got.pointsAwarded;
    // NaN / Infinity must never leak into stored scores
    const finite = Number.isFinite(raw) ? raw : 0;
    const snapped = Math.round(finite * 2) / 2;
    const pointsAwarded = Math.min(Math.max(snapped, 0), rc.points);
    const justification = got.justification || 'No justification provided.';
    return {
      key: rc.key,
      pointsAwarded,
      justification,
      evidenceQuote: got.evidenceQuote,
      needsReview: pointsMismatch(pointsAwarded, rc.points, justification),
    };
  });
  const totalScore = criteria.reduce((s, c) => s + c.pointsAwarded, 0);
  return { criteria, totalScore, maxScore: rubric.maxScore };
}
