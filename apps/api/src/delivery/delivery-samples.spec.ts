import { readFileSync } from 'node:fs';
import { computeDeliveryMetrics, type DeliveryMetricsResult } from './delivery-metrics.js';
import type { TimedWord } from '../transcription/transcription.types.js';

/** Real AssemblyAI word timings for synthetic speech. See docs/delivery-rules.md. */
interface Sample {
  id: string;
  words: TimedWord[];
  expected: DeliveryMetricsResult;
}

const samples: Sample[] = JSON.parse(
  readFileSync(new URL('./delivery-samples.json', import.meta.url), 'utf8'),
);

describe('delivery metrics are repeatable', () => {
  it.each(samples.map((s) => [s.id, s] as const))('%s gives the saved numbers', (_id, sample) => {
    expect(computeDeliveryMetrics(sample.words)).toEqual(sample.expected);
  });

  it.each(samples.map((s) => [s.id, s] as const))(
    '%s gives the same numbers 100 times',
    (_id, sample) => {
      for (let i = 0; i < 100; i++)
        expect(computeDeliveryMetrics(sample.words)).toEqual(sample.expected);
    },
  );

  it.each(samples.map((s) => [s.id, s] as const))('%s ignores input order', (_id, sample) => {
    expect(computeDeliveryMetrics([...sample.words].reverse())).toEqual(sample.expected);
  });

  it('breaks ties when two words share a start time', () => {
    const tied: TimedWord[] = [
      { text: 'short', start: 0, end: 200 },
      { text: 'long', start: 0, end: 900 },
    ];
    expect(computeDeliveryMetrics([...tied].reverse())).toEqual(computeDeliveryMetrics(tied));
  });
});
