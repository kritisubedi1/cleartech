import { describe, expect, it } from 'vitest';
import { align, compare, normalizeWords, wordErrorRate } from './term-check.js';

describe('CT-21 term check', () => {
  it('writes spoken and written forms the same way', () => {
    expect(normalizeWords('O(1) space, um, and O of one.')).toEqual(
      'o of one space and o of one'.split(' '),
    );
    expect(normalizeWords('n^2 and n² and last-in-first-out')).toEqual(
      'n squared and n squared and last in first out'.split(' '),
    );
    expect(normalizeWords("Floyd's algorithm")).toEqual(['floyds', 'algorithm']);
  });

  it('counts substitutions, deletions and insertions', () => {
    const ref = 'a b c d'.split(' ');
    const hyp = 'a x c d e'.split(' ');
    const w = wordErrorRate(align(ref, hyp), ref.length);
    expect(w).toMatchObject({ substitutions: 1, deletions: 0, insertions: 1 });
    expect(w.wer).toBe(0.5);
  });

  it('finds a misheard term and shows what the transcript had', () => {
    const r = compare(
      'We use a linked list and a hash table. The linked list is simple.',
      'We use an index list and a hash table. The linked list is simple.',
      ['linked list', 'hash table', 'binary search tree'],
    );
    const linked = r.terms.find((t) => t.term === 'linked list')!;
    expect(linked).toMatchObject({ expected: 2, correct: 1, heardAs: ['index list'] });
    expect(r.terms.find((t) => t.term === 'hash table')).toMatchObject({ expected: 1, correct: 1 });
    // terms not in the script are not scored
    expect(r.terms.some((t) => t.term === 'binary search tree')).toBe(false);
    expect(r).toMatchObject({ termsExpected: 3, termsCorrect: 2 });
  });

  it('treats O(n) in the transcript as a correct "O of n"', () => {
    const r = compare('it runs in O of n time', 'It runs in O(n) time.', ['O of n']);
    expect(r.terms[0]).toMatchObject({ expected: 1, correct: 1 });
    expect(r.wer.wer).toBe(0);
  });

  it('marks a dropped term as missing', () => {
    const r = compare('push onto the stack now', 'push onto the now', ['stack']);
    expect(r.terms[0]).toMatchObject({ expected: 1, correct: 0, heardAs: ['(missing)'] });
  });
});
