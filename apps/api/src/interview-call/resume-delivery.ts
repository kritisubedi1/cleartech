import { findHedges, type ReplyDelivery, type ResumeFeedbackResponse } from '@cleartech/shared';
import { computeDeliveryMetrics, DELIVERY_THRESHOLDS } from '../delivery/delivery-metrics.js';
import type { TimedWord } from '../transcription/transcription.types.js';

/** Delivery numbers for one reply (same rules as the report) plus unsure phrases. */
export function replyDelivery(words: TimedWord[], transcript: string): ReplyDelivery {
  const m = computeDeliveryMetrics(words);
  return {
    wordCount: m.wordCount,
    speakingTimeMs: m.speakingTimeMs,
    wordsPerMinute: m.wordsPerMinute,
    fillerCount: m.fillerCount,
    longPauseCount: m.longPauseCount,
    hedges: findHedges(transcript).slice(0, 50),
  };
}

type Summary = ResumeFeedbackResponse['delivery'];
const t = DELIVERY_THRESHOLDS;
// only mention unsure phrases if there are this many per reply
const HEDGES_PER_REPLY = 2;

/** Delivery over the whole interview. Notes only, never a score. */
export function summarizeDelivery(replies: ReplyDelivery[]): Summary {
  const spoken = replies.filter((r) => r.wordCount > 0);
  const words = spoken.reduce((n, r) => n + r.wordCount, 0);
  const ms = spoken.reduce((n, r) => n + r.speakingTimeMs, 0);
  const fillerCount = spoken.reduce((n, r) => n + r.fillerCount, 0);
  const longPauseCount = spoken.reduce((n, r) => n + r.longPauseCount, 0);
  const hedges = spoken.flatMap((r) => r.hedges);
  const wordsPerMinute = ms > 0 ? Math.round((words / ms) * 60_000) : 0;
  const pace: Summary['pace'] = !spoken.length
    ? 'none'
    : wordsPerMinute < t.slowWpm
      ? 'slow'
      : wordsPerMinute > t.fastWpm
        ? 'fast'
        : 'typical';

  const counts = new Map<string, number>();
  for (const h of hedges) counts.set(h, (counts.get(h) ?? 0) + 1);
  const topHedges = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([h]) => (h.startsWith('i') ? `I${h.slice(1)}` : h));

  const notes: string[] = [];
  if (!spoken.length)
    notes.push('No speech was picked up, so there is nothing to note about delivery.');
  else {
    notes.push(
      pace === 'slow'
        ? `You spoke at about ${wordsPerMinute} words per minute, slower than the usual ${t.slowWpm} to ${t.fastWpm}. A little faster keeps the story moving.`
        : pace === 'fast'
          ? `You spoke at about ${wordsPerMinute} words per minute, faster than the usual ${t.slowWpm} to ${t.fastWpm}. Slowing down helps the interviewer follow.`
          : `Your pace, about ${wordsPerMinute} words per minute, was in the usual range.`,
    );
    const minutes = ms / 60_000;
    notes.push(
      fillerCount === 0
        ? 'You used no filler words like "um" or "uh".'
        : ms >= t.minSpeechForRateMs && fillerCount / minutes >= t.frequentFillersPerMin
          ? `You said "um" or "uh" ${fillerCount} times. A short silent pause sounds more sure than a filler.`
          : `You said "um" or "uh" ${fillerCount} ${fillerCount === 1 ? 'time' : 'times'}, which is fine.`,
    );
    if (longPauseCount >= t.frequentLongPauses)
      notes.push(
        `There were ${longPauseCount} pauses longer than ${t.longPauseMs / 1000} seconds. Saying what you're thinking keeps the interviewer with you.`,
      );
    if (hedges.length >= HEDGES_PER_REPLY * spoken.length)
      notes.push(
        `Phrases like "${topHedges.join('", "')}" came up ${hedges.length} times. When you know something, say it plainly: "I used X because Y".`,
      );
  }

  return {
    wordsPerMinute,
    pace,
    slowWpm: t.slowWpm,
    fastWpm: t.fastWpm,
    fillerCount,
    longPauseCount,
    hedgeCount: hedges.length,
    topHedges,
    notes,
  };
}
