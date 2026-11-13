import { describe, expect, it } from 'vitest';
import { splitByEvidence } from './evidence.ts';

describe('splitByEvidence', () => {
  const transcript = 'So a stack is, um, last in first out. A queue is first in first out.';

  it('highlights a quote even with a filler in between', () => {
    const parts = splitByEvidence(transcript, [{ key: 'lifo', quote: 'a stack is last in first out' }]);
    const hit = parts.find((p) => p.key === 'lifo');
    expect(hit?.text).toBe('a stack is, um, last in first out');
    expect(parts.map((p) => p.text).join('')).toBe(transcript);
  });

  it('skips quotes that are missing or not in the transcript', () => {
    const parts = splitByEvidence(transcript, [
      { key: 'a', quote: null },
      { key: 'b', quote: 'a heap is a tree' },
    ]);
    expect(parts).toEqual([{ text: transcript, key: null }]);
  });

  it('keeps parts in order and does not overlap', () => {
    const parts = splitByEvidence(transcript, [
      { key: 'fifo', quote: 'A queue is first in first out' },
      { key: 'lifo', quote: 'stack is um last in first out' },
      { key: 'dup', quote: 'first in first out' },
    ]);
    expect(parts.filter((p) => p.key).map((p) => p.key)).toEqual(['lifo', 'fifo']);
    expect(parts.map((p) => p.text).join('')).toBe(transcript);
  });
});
