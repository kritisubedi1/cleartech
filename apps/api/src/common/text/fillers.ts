/**
 * Filler tokens produced by AssemblyAI when `disfluencies: true`.
 * Shared by BOTH pipelines, but for opposite reasons:
 *  - delivery counts them (observation)
 *  - content-grading strips them so they can never influence the correctness score
 *
 * v1 deliberately excludes ambiguous words like "like", "so", "you know":
 * they are often meaningful ("a structure like a heap") and would create false positives.
 */
export const FILLER_TOKENS: ReadonlySet<string> = new Set([
  'um', 'umm', 'uh', 'uhh', 'uhm', 'er', 'erm', 'ah', 'hmm', 'mm', 'mhm',
]);

export function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z']/g, '');
}

export function isFiller(word: string): boolean {
  return FILLER_TOKENS.has(normalizeToken(word));
}

/** Removes filler tokens and collapses whitespace. */
export function stripFillers(text: string): string {
  return text
    .split(/\s+/)
    .filter((w) => w.length > 0 && !isFiller(w))
    .join(' ');
}
