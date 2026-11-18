/**
 * Pipeline 2: how the answer was said (pace, fillers, pauses).
 *
 * Plain rules on the word timings, no AI, so the same input always gives the same result.
 * This folder must never import from ../content-grading (src/architecture.spec.ts checks it),
 * so it can't see the technical score.
 */
import { isFiller } from '../common/text/fillers.js';
import type { TimedWord } from '../transcription/transcription.types.js';

export const DELIVERY_RULES_VERSION = 'delivery-rules-v3';

/** Thresholds are versioned with DELIVERY_RULES_VERSION. Change one => bump the version. */
export const DELIVERY_THRESHOLDS = {
  pauseMs: 500, // gap between words that counts as a pause
  longPauseMs: 2000, // gap that counts as a long pause
  slowWpm: 110,
  fastWpm: 170,
  frequentFillersPerMin: 4,
  frequentLongPauses: 3,
  // below this much speech, a per-minute filler rate isn't meaningful (v2, issue #60)
  minSpeechForRateMs: 30_000,
} as const;

export interface DeliveryMetricsResult {
  rulesVersion: string;
  wordCount: number;
  speakingTimeMs: number;
  wordsPerMinute: number;
  fillerCount: number;
  fillerPerMinute: number;
  pauseCount: number;
  longPauseCount: number;
  meanPauseMs: number;
  observations: string[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The provider can join spoken words ("last-in-first-out"), so each part counts (v3, CT-11). */
const spokenWords = (text: string) => text.split('-').filter((part) => part.trim()).length;

/** Equal start times need a full tie-break, or the result would depend on input order. */
function byTime(a: TimedWord, b: TimedWord): number {
  return a.start - b.start || a.end - b.end || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0);
}

export function computeDeliveryMetrics(
  words: TimedWord[],
  t = DELIVERY_THRESHOLDS,
): DeliveryMetricsResult {
  const sorted = [...words].filter((w) => w.text.trim().length > 0).sort(byTime);

  if (sorted.length === 0) {
    return {
      rulesVersion: DELIVERY_RULES_VERSION,
      wordCount: 0,
      speakingTimeMs: 0,
      wordsPerMinute: 0,
      fillerCount: 0,
      fillerPerMinute: 0,
      pauseCount: 0,
      longPauseCount: 0,
      meanPauseMs: 0,
      observations: ['No speech was detected in this recording.'],
    };
  }

  const speakingTimeMs = Math.max(sorted[sorted.length - 1].end - sorted[0].start, 1);
  const minutes = speakingTimeMs / 60_000;

  const fillerCount = sorted.filter((w) => isFiller(w.text)).length;
  const wordCount = sorted
    .filter((w) => !isFiller(w.text))
    .reduce((total, w) => total + spokenWords(w.text), 0);

  const pauses: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].start - sorted[i - 1].end;
    if (gap >= t.pauseMs) pauses.push(gap);
  }
  const longPauseCount = pauses.filter((g) => g >= t.longPauseMs).length;

  const wordsPerMinute = round1(wordCount / minutes);
  const fillerPerMinute = round1(fillerCount / minutes);
  const meanPauseMs = pauses.length ? Math.round(pauses.reduce((a, b) => a + b, 0) / pauses.length) : 0;

  const observations: string[] = [];
  if (wordsPerMinute < t.slowWpm)
    observations.push(
      `Your pace was about ${wordsPerMinute} words per minute, slower than the typical ${t.slowWpm}-${t.fastWpm} range for technical explanations.`,
    );
  else if (wordsPerMinute > t.fastWpm)
    observations.push(
      `Your pace was about ${wordsPerMinute} words per minute, faster than the typical ${t.slowWpm}-${t.fastWpm} range. Slowing down can help listeners follow.`,
    );
  else observations.push(`Your pace (${wordsPerMinute} words per minute) was within the typical range.`);

  const fillers = `${fillerCount} filler ${fillerCount === 1 ? 'word' : 'words'}`;
  if (speakingTimeMs < t.minSpeechForRateMs)
    // too short to say how often: just report the count (v2, issue #60)
    observations.push(
      fillerCount === 0 ? 'You used no filler words.' : `You used ${fillers} in this short answer.`,
    );
  else if (fillerPerMinute >= t.frequentFillersPerMin)
    observations.push(
      `You used ${fillers} (about ${fillerPerMinute} per minute). Pausing silently instead of saying "um" can sound more confident.`,
    );
  else observations.push(`Filler words were infrequent (${fillerCount} total).`);

  if (longPauseCount >= t.frequentLongPauses)
    observations.push(
      `There were ${longPauseCount} pauses longer than ${t.longPauseMs / 1000} seconds. Thinking aloud during long pauses keeps the interviewer engaged.`,
    );

  return {
    rulesVersion: DELIVERY_RULES_VERSION,
    wordCount,
    speakingTimeMs,
    wordsPerMinute,
    fillerCount,
    fillerPerMinute,
    pauseCount: pauses.length,
    longPauseCount,
    meanPauseMs,
    observations,
  };
}
