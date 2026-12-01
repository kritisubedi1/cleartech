import type { ResumeFeedbackResponse } from '@cleartech/shared';

/**
 * Resume interview results for My progress. Only the numbers (pace, fillers, pauses), never
 * what was said. Saved in this browser only, per participant code.
 */
export interface ResumeRun {
  at: string;
  wordsPerMinute: number;
  fillerCount: number;
  longPauseCount: number;
  hedgeCount: number;
  /** answered, not skipped */
  answered: number;
}

const KEEP = 30;
const key = (code: string) => `cleartech:resume-runs:${code}`;

export function loadResumeRuns(code: string): ResumeRun[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key(code)) ?? '[]') as unknown;
    return Array.isArray(raw) ? (raw as ResumeRun[]).filter((r) => typeof r?.at === 'string') : [];
  } catch {
    return [];
  }
}

export function saveResumeRun(
  code: string,
  feedback: ResumeFeedbackResponse,
  answered: number,
  now = new Date(),
): void {
  const d = feedback.delivery;
  if (d.pace === 'none') return; // nothing was said, nothing to compare
  const run: ResumeRun = {
    at: now.toISOString(),
    wordsPerMinute: d.wordsPerMinute,
    fillerCount: d.fillerCount,
    longPauseCount: d.longPauseCount,
    hedgeCount: d.hedgeCount,
    answered,
  };
  try {
    localStorage.setItem(key(code), JSON.stringify([...loadResumeRuns(code), run].slice(-KEEP)));
  } catch {
    // storage full or blocked: just skip saving
  }
}
