/**
 * CT-21: compare a transcript with the script the speaker read, to measure how well
 * transcription handles technical terms and accents. Pure functions, no network.
 */
import { isFiller } from '../common/text/fillers.js';

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

/**
 * Lower case, no punctuation, no fillers, and the same spelling for things a person says
 * one way but a transcript may write another way: "O(1)" and "O of one", "n^2" and
 * "n squared", "last-in-first-out" and "last in first out".
 */
export function normalizeWords(text: string): string[] {
  const t = text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\bo\s*\(\s*/g, ' o of ')
    .replace(/\^\s*2\b|²/g, ' squared ')
    .replace(/[-–—/_]/g, ' ')
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/'s\b/g, 's')
    .replace(/'/g, '');
  return t
    .split(/\s+/)
    .filter((w) => w.length > 0 && !isFiller(w))
    .map((w) => (/^\d+$/.test(w) && Number(w) <= 10 ? NUMBER_WORDS[Number(w)] : w));
}

export type Step =
  | { op: 'match'; ref: number; hyp: number }
  | { op: 'sub'; ref: number; hyp: number }
  | { op: 'del'; ref: number }
  | { op: 'ins'; hyp: number };

/** Word-level edit alignment (Levenshtein), so we know what each script word became. */
export function align(ref: string[], hyp: string[]): Step[] {
  const n = ref.length;
  const m = hyp.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      d[i][j] = Math.min(
        d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1),
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
      );
  const steps: Step[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1)) {
      steps.push({ op: ref[i - 1] === hyp[j - 1] ? 'match' : 'sub', ref: i - 1, hyp: j - 1 });
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      steps.push({ op: 'del', ref: i - 1 });
      i--;
    } else {
      steps.push({ op: 'ins', hyp: j - 1 });
      j--;
    }
  }
  return steps.reverse();
}

export interface WerResult {
  words: number;
  substitutions: number;
  deletions: number;
  insertions: number;
  /** (S + D + I) / words in the script, as a fraction */
  wer: number;
}

export function wordErrorRate(steps: Step[], refWords: number): WerResult {
  const count = (op: Step['op']) => steps.filter((s) => s.op === op).length;
  const substitutions = count('sub');
  const deletions = count('del');
  const insertions = count('ins');
  return {
    words: refWords,
    substitutions,
    deletions,
    insertions,
    wer: refWords === 0 ? 0 : (substitutions + deletions + insertions) / refWords,
  };
}

export interface TermResult {
  term: string;
  /** times the term appears in the script */
  expected: number;
  /** of those, how many came through word for word */
  correct: number;
  /** what the transcript had instead, for each miss */
  heardAs: string[];
}

/** Finds every place a term appears in the script and checks what the transcript had there. */
export function checkTerms(terms: string[], ref: string[], hyp: string[], steps: Step[]) {
  // for each script word: the transcript words aligned to it (ins attach to the word before)
  const toHyp: string[][] = ref.map(() => []);
  const exact: boolean[] = ref.map(() => false);
  let last = -1;
  for (const s of steps) {
    if (s.op === 'match' || s.op === 'sub') {
      toHyp[s.ref].push(hyp[s.hyp]);
      exact[s.ref] = s.op === 'match';
      last = s.ref;
    } else if (s.op === 'del') last = s.ref;
    else if (last >= 0) toHyp[last].push(hyp[s.hyp]);
  }

  const seen = new Set<string>();
  const results: TermResult[] = [];
  for (const raw of terms) {
    const words = normalizeWords(raw);
    const key = words.join(' ');
    if (!words.length || seen.has(key)) continue;
    seen.add(key);
    const r: TermResult = { term: raw, expected: 0, correct: 0, heardAs: [] };
    for (let i = 0; i + words.length <= ref.length; i++) {
      if (!words.every((w, k) => ref[i + k] === w)) continue;
      r.expected += 1;
      const span = Array.from({ length: words.length }, (_, k) => i + k);
      // an extra word inserted inside the term also counts as a miss
      const ok =
        span.every((k) => exact[k]) && span.slice(0, -1).every((k) => toHyp[k].length === 1);
      if (ok) r.correct += 1;
      else r.heardAs.push(span.flatMap((k) => toHyp[k]).join(' ') || '(missing)');
    }
    if (r.expected > 0) results.push(r);
  }
  // longer terms first, so "binary search tree" is reported before "tree"
  return results.sort((a, b) => b.term.length - a.term.length || a.term.localeCompare(b.term));
}

export interface RunSummary {
  wer: WerResult;
  terms: TermResult[];
  termsExpected: number;
  termsCorrect: number;
}

export function compare(script: string, transcript: string, terms: string[]): RunSummary {
  const ref = normalizeWords(script);
  const hyp = normalizeWords(transcript);
  const steps = align(ref, hyp);
  const termResults = checkTerms(terms, ref, hyp, steps);
  return {
    wer: wordErrorRate(steps, ref.length),
    terms: termResults,
    termsExpected: termResults.reduce((s, t) => s + t.expected, 0),
    termsCorrect: termResults.reduce((s, t) => s + t.correct, 0),
  };
}
