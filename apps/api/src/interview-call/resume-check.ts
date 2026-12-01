import { normalizeForMatch, RESUME_QUESTION_COUNT } from '@cleartech/shared';
import type { ResumeQuestion } from './follow-up.types.js';

const words = (text: string) =>
  normalizeForMatch(text)
    .split(/[^\p{L}\p{N}+#.]+/u)
    .map((w) => w.replace(/\.+$/, ''))
    .filter((w) => w.length >= 3);

/**
 * Keeps only questions about things really on the resume. The anchor has to be in the resume
 * word for word, the question has to mention it, and each item is used once.
 */
export function groundedQuestions(items: ResumeQuestion[], resume: string): string[] {
  const doc = normalizeForMatch(resume);
  const used = new Set<string>();
  const kept: string[] = [];
  for (const { question, anchor } of items) {
    const a = normalizeForMatch(anchor).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, '');
    if (a.length < 2 || !doc.includes(a) || used.has(a)) continue;
    const q = new Set(words(question));
    if (!words(a).some((w) => q.has(w))) continue;
    if (question.trim().length < 15) continue;
    used.add(a);
    kept.push(question.trim());
  }
  return kept.slice(0, RESUME_QUESTION_COUNT);
}
