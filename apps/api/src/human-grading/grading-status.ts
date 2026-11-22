// CT-31 progress check: who still has to grade which answer, and which transcripts still
// need a term check. It only uses names and counts, never scores, so anyone can run it
// while blind grading is going on. CLI: npm run grading:status
import { isAuthor } from './human-grading.service.js';

export interface StatusAnswer {
  participantCode: string;
  questionSlug: string;
  /** null when the question has no author */
  author: string | null;
  /** display names of the people who have graded this answer */
  gradedBy: string[];
  hasTermCheck: boolean;
}

export interface GradingStatus {
  /** Evaluators whose display name matches a question author: the real graders. */
  graders: string[];
  /** Evaluator accounts whose name matches no author: they would see every answer. */
  unknownEvaluators: string[];
  /** Authors with no evaluator account, so their questions are short of a grader. */
  authorsWithoutAccount: string[];
  answers: number;
  fullyGraded: number;
  missingTermCheck: number;
  /** For each grader, the answers they still have to grade. */
  todo: Record<string, string[]>;
  /** Answers graded by their own author (should never happen). */
  gradedByAuthor: string[];
  /** Answers that need more graders than are available (e.g. no author on the question). */
  problems: string[];
  done: boolean;
}

const label = (a: StatusAnswer) => `${a.participantCode} ${a.questionSlug}`;

/** `questionAuthors`: the author of every question in the bank, so graders are known even
 *  when nobody has answered their questions yet. */
export function gradingStatus(
  evaluators: string[],
  questionAuthors: (string | null)[],
  answers: StatusAnswer[],
): GradingStatus {
  const authors = [
    ...new Set(questionAuthors.map((a) => a?.trim()).filter((x): x is string => !!x)),
  ];
  const graders = evaluators.filter((e) => authors.some((au) => isAuthor(au, e)));
  const unknownEvaluators = evaluators.filter((e) => !graders.includes(e));
  const authorsWithoutAccount = authors.filter((au) => !evaluators.some((e) => isAuthor(au, e)));

  const todo: Record<string, string[]> = Object.fromEntries(graders.map((g) => [g, []]));
  const gradedByAuthor: string[] = [];
  const problems: string[] = [];
  let fullyGraded = 0;

  for (const a of answers) {
    if (a.gradedBy.length >= 2) fullyGraded++;
    if (a.gradedBy.some((g) => isAuthor(a.author, g))) gradedByAuthor.push(label(a));
    if (!a.author) problems.push(`${label(a)}: the question has no author, so nobody is excluded`);

    const expected = graders.filter((g) => !isAuthor(a.author, g));
    const missing = expected.filter((g) => !a.gradedBy.includes(g));
    // only ask for as many grades as are still needed to reach two
    const needed = Math.max(0, 2 - a.gradedBy.length);
    if (needed > missing.length)
      problems.push(
        `${label(a)}: needs ${needed} more grade(s) but only ${missing.length} grader(s) can give one`,
      );
    if (needed > 0) for (const g of missing) todo[g]!.push(label(a));
  }

  const missingTermCheck = answers.filter((a) => !a.hasTermCheck).length;
  return {
    graders,
    unknownEvaluators,
    authorsWithoutAccount,
    answers: answers.length,
    fullyGraded,
    missingTermCheck,
    todo,
    gradedByAuthor,
    problems,
    done:
      answers.length > 0 &&
      fullyGraded === answers.length &&
      missingTermCheck === 0 &&
      gradedByAuthor.length === 0,
  };
}
