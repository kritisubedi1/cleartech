// CT-31: shows how far blind human grading has got. Prints names and counts only, never
// scores, so a grader can run it without seeing anyone's marks.
//
//   npm run grading:status
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { gradingStatus } from '../src/human-grading/grading-status.js';

loadDotenv({
  path: [resolve(import.meta.dirname, '../.env'), resolve(import.meta.dirname, '../../../.env')],
  quiet: true,
});

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
try {
  const [evaluators, questions, answers] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ['GRADER', 'ADMIN'] } },
      select: { displayName: true },
    }),
    prisma.question.findMany({ select: { author: true } }),
    prisma.answer.findMany({
      where: { status: 'COMPLETE' },
      orderBy: { createdAt: 'asc' },
      select: {
        question: { select: { slug: true, author: true } },
        session: { select: { user: { select: { participantCode: true } } } },
        humanGrades: { select: { grader: { select: { displayName: true } } } },
        termAudit: { select: { answerId: true } },
      },
    }),
  ]);

  const s = gradingStatus(
    evaluators.map((e) => e.displayName ?? '(no name)'),
    questions.map((q) => q.author),
    answers.map((a) => ({
      participantCode: a.session.user.participantCode ?? '—',
      questionSlug: a.question.slug,
      author: a.question.author,
      gradedBy: a.humanGrades.map((g) => g.grader.displayName ?? '(no name)'),
      hasTermCheck: !!a.termAudit,
    })),
  );

  console.log(`Answers: ${s.answers}`);
  console.log(`  with two human grades: ${s.fullyGraded}`);
  console.log(`  without a term check:  ${s.missingTermCheck}`);
  console.log(`Graders: ${s.graders.join(', ') || '(none)'}`);
  for (const [g, items] of Object.entries(s.todo)) {
    console.log(`\n${g} still has to grade ${items.length}:`);
    items.forEach((i) => console.log(`  ${i}`));
  }
  const warn = (title: string, xs: string[]) => {
    if (!xs.length) return;
    console.log(`\n${title}`);
    xs.forEach((x) => console.log(`  ${x}`));
  };
  warn(
    'Evaluator accounts whose name matches no question author (they see every answer; rename with npm run grader:add -- <email> "<full name as in the YAML>"):',
    s.unknownEvaluators,
  );
  warn('Question authors with no evaluator account:', s.authorsWithoutAccount);
  warn('Answers graded by the person who wrote the question:', s.gradedByAuthor);
  warn('Problems:', s.problems);
  console.log(
    s.done ? '\nCT-31 done: every answer has two grades and a term check.' : '\nNot done yet.',
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
