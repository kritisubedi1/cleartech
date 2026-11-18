import { ANSWER_STATUSES, type AnswerStatus } from '@cleartech/shared';

/** Small pure helpers for the admin console, kept apart from Prisma so they are easy to test. */

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC day key like "2026-11-13". */
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** How many dates fall on each of the last `days` days (oldest first, today last). */
export function dailyCounts(dates: Date[], now: Date, days = 14) {
  const keys = Array.from({ length: days }, (_, i) =>
    dayKey(new Date(now.getTime() - (days - 1 - i) * DAY_MS)),
  );
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const d of dates) {
    const k = dayKey(d);
    if (counts.has(k)) counts.set(k, counts.get(k)! + 1);
  }
  return keys.map((day) => ({ day, answers: counts.get(day)! }));
}

/** Every answer status with a count, zero for the ones not present. */
export function statusCounts(rows: { status: AnswerStatus; count: number }[]) {
  const out = Object.fromEntries(ANSWER_STATUSES.map((s) => [s, 0])) as Record<
    AnswerStatus,
    number
  >;
  for (const r of rows) out[r.status] += r.count;
  return out;
}

/** Split finished answers by how many human grades they have (0, 1, or 2 and more). */
export function gradeSplit(gradesPerAnswer: number[]) {
  let noGrades = 0;
  let oneGrade = 0;
  let twoGrades = 0;
  for (const n of gradesPerAnswer) {
    if (n <= 0) noGrades += 1;
    else if (n === 1) oneGrade += 1;
    else twoGrades += 1;
  }
  return { completeAnswers: gradesPerAnswer.length, noGrades, oneGrade, twoGrades };
}

/** The latest of a list of dates, or null. */
export function latest(dates: (Date | null | undefined)[]): Date | null {
  let best: Date | null = null;
  for (const d of dates) if (d && (!best || d > best)) best = d;
  return best;
}
