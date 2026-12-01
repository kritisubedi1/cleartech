import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResumeFeedbackResponse } from '@cleartech/shared';
import { loadResumeRuns, saveResumeRun } from './resumeHistory.ts';

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const feedback = (over: Partial<ResumeFeedbackResponse['delivery']> = {}) =>
  ({
    delivery: {
      wordsPerMinute: 140,
      pace: 'typical',
      slowWpm: 110,
      fastWpm: 170,
      fillerCount: 3,
      longPauseCount: 1,
      hedgeCount: 2,
      topHedges: ['I think'],
      notes: ['a note'],
      ...over,
    },
    items: [{ question: 'Q?', strength: 'secret strength text', improve: 'secret tip' }],
    overall: 'secret overall',
  }) as ResumeFeedbackResponse;

let store: ReturnType<typeof fakeStorage>;
beforeEach(() => {
  store = fakeStorage();
  vi.stubGlobal('localStorage', store);
});
afterEach(() => vi.unstubAllGlobals());

describe('resume interview history (this browser only)', () => {
  it('keeps only the delivery counts, never the questions or the written feedback', () => {
    saveResumeRun('P07', feedback(), 2, new Date('2026-12-01T10:00:00Z'));
    expect(loadResumeRuns('P07')).toEqual([
      {
        at: '2026-12-01T10:00:00.000Z',
        wordsPerMinute: 140,
        fillerCount: 3,
        longPauseCount: 1,
        hedgeCount: 2,
        answered: 2,
      },
    ]);
    expect([...store.data.values()].join()).not.toMatch(/secret|Q\?|I think/);
  });

  it('keeps each student apart on a shared laptop', () => {
    saveResumeRun('P07', feedback(), 1);
    saveResumeRun('P08', feedback({ wordsPerMinute: 99 }), 1);
    expect(loadResumeRuns('P07')).toHaveLength(1);
    expect(loadResumeRuns('P08')[0].wordsPerMinute).toBe(99);
    expect(loadResumeRuns('P09')).toEqual([]);
  });

  it('skips an interview where nothing was said', () => {
    saveResumeRun('P07', feedback({ pace: 'none', wordsPerMinute: 0 }), 0);
    expect(loadResumeRuns('P07')).toEqual([]);
  });

  it('keeps the latest 30', () => {
    for (let n = 0; n < 35; n++) saveResumeRun('P07', feedback({ wordsPerMinute: n }), 1);
    const runs = loadResumeRuns('P07');
    expect(runs).toHaveLength(30);
    expect(runs[0].wordsPerMinute).toBe(5);
    expect(runs[29].wordsPerMinute).toBe(34);
  });

  it('copes with broken or blocked storage', () => {
    store.data.set('cleartech:resume-runs:P07', '{not json');
    expect(loadResumeRuns('P07')).toEqual([]);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(() => saveResumeRun('P07', feedback(), 1)).not.toThrow();
  });
});
