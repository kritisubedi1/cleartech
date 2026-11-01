import { computeDeliveryMetrics, DELIVERY_RULES_VERSION } from './delivery-metrics.js';
import type { TimedWord } from '../transcription/transcription.types.js';

/** Builds evenly spaced words: each word lasts `dur` ms with `gap` ms between words. */
function words(texts: string[], dur = 300, gap = 100, startAt = 0): TimedWord[] {
  let t = startAt;
  return texts.map((text) => {
    const w = { text, start: t, end: t + dur };
    t += dur + gap;
    return w;
  });
}

describe('computeDeliveryMetrics', () => {
  it('handles empty input without dividing by zero', () => {
    const r = computeDeliveryMetrics([]);
    expect(r.wordCount).toBe(0);
    expect(r.wordsPerMinute).toBe(0);
    expect(r.observations[0]).toMatch(/No speech/);
    expect(r.rulesVersion).toBe(DELIVERY_RULES_VERSION);
  });

  it('computes words per minute excluding fillers', () => {
    // 150 words * 400ms = 60s minus trailing gap => ~150 wpm
    const r = computeDeliveryMetrics(words(Array(150).fill('node')));
    expect(r.wordCount).toBe(150);
    expect(r.wordsPerMinute).toBeGreaterThan(145);
    expect(r.wordsPerMinute).toBeLessThan(155);
    expect(r.observations[0]).toMatch(/within the typical range/);
  });

  it('counts fillers case/punctuation-insensitively and does not count them as words', () => {
    const r = computeDeliveryMetrics(words(['Um,', 'use', 'a', 'uh', 'hash', 'map', 'UMM']));
    expect(r.fillerCount).toBe(3);
    expect(r.wordCount).toBe(4);
  });

  it('counts each part of a hyphenated token as a word (v3)', () => {
    const r = computeDeliveryMetrics(words(['a', 'last-in-first-out', 'stack.']));
    expect(r.wordCount).toBe(6);
  });

  it('does not treat meaningful words like "like" as fillers (v1 rule)', () => {
    const r = computeDeliveryMetrics(words(['a', 'structure', 'like', 'a', 'heap']));
    expect(r.fillerCount).toBe(0);
  });

  it('detects pauses and long pauses from gaps between words', () => {
    const w: TimedWord[] = [
      { text: 'first', start: 0, end: 300 },
      { text: 'second', start: 900, end: 1200 }, // 600ms pause
      { text: 'third', start: 3500, end: 3800 }, // 2300ms long pause
      { text: 'fourth', start: 3900, end: 4200 }, // 100ms, not a pause
    ];
    const r = computeDeliveryMetrics(w);
    expect(r.pauseCount).toBe(2);
    expect(r.longPauseCount).toBe(1);
    expect(r.meanPauseMs).toBe(1450);
  });

  it('flags slow and fast pace with neutral observations', () => {
    const slow = computeDeliveryMetrics(words(Array(20).fill('x'), 300, 1700)); // ~30 wpm
    expect(slow.observations[0]).toMatch(/slower than/);
    const fast = computeDeliveryMetrics(words(Array(100).fill('x'), 150, 50)); // ~300 wpm
    expect(fast.observations[0]).toMatch(/faster than/);
  });

  it('is independent of word order in the input array', () => {
    const w = words(['a', 'um', 'b', 'c']);
    expect(computeDeliveryMetrics([...w].reverse())).toEqual(computeDeliveryMetrics(w));
  });

  it('exposes no field that could carry a content/correctness score', () => {
    const keys = Object.keys(computeDeliveryMetrics(words(['a', 'b'])));
    expect(keys.some((k) => /score|correct|content|grade/i.test(k))).toBe(false);
  });

  it('says "1 filler word" for one and "2 filler words" for two (#59)', () => {
    const answer = (fillers: string[]) =>
      computeDeliveryMetrics(
        words([...fillers, ...Array(10).fill('x')], 300, 300),
      ).observations.join(' ');
    expect(answer(['um'])).toMatch(/You used 1 filler word in/);
    expect(answer(['um'])).not.toMatch(/1 filler words/);
    expect(answer(['um', 'uh'])).toMatch(/You used 2 filler words in/);
  });

  it('does not give a per-minute filler rate for short answers (#60)', () => {
    // the CT-04 case: one "uh" in about 10 seconds
    const short = computeDeliveryMetrics([
      ...words(['uh'], 300, 0, 0),
      ...words(Array(11).fill('x'), 300, 500, 400),
    ]);
    expect(short.speakingTimeMs).toBeLessThan(30_000);
    expect(short.observations.join(' ')).toMatch(/You used 1 filler word in this short answer/);
    expect(short.observations.join(' ')).not.toMatch(/filler.*per minute/);
    // the number is still stored for the research export
    expect(short.fillerPerMinute).toBeGreaterThan(0);
  });
});
