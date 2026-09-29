import type { Prisma } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

/** Which rubric versions may be used for grading right now. Pilot: LOCKED only. */
export function usableRubricWhere(): Prisma.RubricWhereInput {
  return env().ALLOW_UNLOCKED_RUBRICS ? { status: { not: 'RETIRED' } } : { status: 'LOCKED' };
}
