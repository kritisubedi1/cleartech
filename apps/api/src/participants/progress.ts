import { TRACKS, type ProgressAnswer, type ProgressResponse, type Track } from '@cleartech/shared';
import { DELIVERY_THRESHOLDS } from '../delivery/delivery-metrics.js';

export interface ProgressRow {
  answerId: string;
  questionTitle: string;
  track: Track;
  answeredAt: Date;
  score: number;
  maxScore: number;
  wordsPerMinute: number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/** Turns a student's finished answers into their progress page. Pure, so it's easy to test. */
export function buildProgress(rows: ProgressRow[], sessions: number): ProgressResponse {
  const answers: ProgressAnswer[] = [...rows]
    .sort((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime())
    .map((r) => ({
      answerId: r.answerId,
      questionTitle: r.questionTitle,
      track: r.track,
      answeredAt: r.answeredAt.toISOString(),
      score: r.score,
      maxScore: r.maxScore,
      percent: r.maxScore > 0 ? round1((r.score / r.maxScore) * 100) : 0,
      wordsPerMinute: r.wordsPerMinute === null ? null : Math.round(r.wordsPerMinute),
    }));

  const byTrack = TRACKS.map((track) => {
    const mine = answers.filter((a) => a.track === track);
    return { track, answers: mine.length, averagePercent: avg(mine.map((a) => a.percent)) };
  }).filter((t) => t.answers > 0);

  return {
    answers,
    byTrack,
    averagePercent: answers.length ? avg(answers.map((a) => a.percent)) : null,
    sessions,
    typicalPace: { min: DELIVERY_THRESHOLDS.slowWpm, max: DELIVERY_THRESHOLDS.fastWpm },
  };
}
