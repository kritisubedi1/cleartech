/**
 * #88: a light code check on top of the #86 prompt fix. It does not change any
 * score. It only finds criteria where the points clearly disagree with the
 * justification, so a person can look at them.
 */
const PARTIAL_OR_NONE = /\b(partial(ly)?|not met|no credit|not mentioned|not addressed|missing)\b/i;
const FULL = /\b(fully met|full credit|full marks)\b/i;

export function pointsMismatch(pointsAwarded: number, maxPoints: number, justification: string): boolean {
  if (pointsAwarded >= maxPoints) return PARTIAL_OR_NONE.test(justification);
  if (pointsAwarded === 0) return FULL.test(justification);
  return false;
}
