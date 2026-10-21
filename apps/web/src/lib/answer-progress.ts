import type { AnswerStatus } from '@cleartech/shared';

export const STAGES = ['Uploading', 'Transcribing', 'Scoring', 'Done'] as const;
export type Stage = (typeof STAGES)[number];

/** Which step of the four a processing answer is on. Returns -1 when nothing is happening. */
export function stageIndex(phase: AnswerStatus | 'UPLOADING' | null): number {
  switch (phase) {
    case 'UPLOADING':
      return 0;
    case 'UPLOADED':
    case 'TRANSCRIBING':
      return 1;
    case 'TRANSCRIBED':
    case 'SCORING':
      return 2;
    case 'COMPLETE':
      return 3;
    default:
      return -1;
  }
}

export const mmss = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

/** Spoken countdown cues for screen readers, only at a few moments so it isn't noisy. */
export function timeCue(secondsLeft: number): string {
  if (secondsLeft === 60) return '1 minute left';
  if (secondsLeft === 30) return '30 seconds left';
  if (secondsLeft === 10) return '10 seconds left';
  return '';
}

/** The answer to show for each question: the newest attempt wins. */
export function latestAnswerPerQuestion<T extends { questionId: string; createdAt: string }>(
  answers: T[],
): Map<string, T> {
  const latest = new Map<string, T>();
  for (const a of answers) {
    const prev = latest.get(a.questionId);
    if (!prev || a.createdAt > prev.createdAt) latest.set(a.questionId, a);
  }
  return latest;
}
