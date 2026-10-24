/**
 * Spoken forms of common Big-O answers, sent to AssemblyAI as extra key terms with every
 * question (issue #58). In the CT-04 test "O of one extra space" came back as
 * "O of extra space", which cost the student half a point for a transcription mistake.
 * Key terms make the speech model expect these phrases. Each term is at most 6 words,
 * the provider's limit.
 */
export const SPOKEN_COMPLEXITY_TERMS = [
  'O of one',
  'O of n',
  'O of log n',
  'O of n log n',
  'O of n squared',
  'O of two to the n',
  'constant space',
  'linear time',
] as const;

/** Question key terms first, then the spoken Big-O forms, without duplicates. */
export function transcriptionKeyTerms(questionTerms: string[]): string[] {
  return [...new Set([...questionTerms, ...SPOKEN_COMPLEXITY_TERMS])];
}
