// Makes a MUN email an evaluator (grader) account for the blind grading screen.
//
//   npm run grader:add -- someone@mun.ca "Grader A"
//
// The evaluator then logs in on the normal login page with that email and a code,
// and lands on the grading screen. The email itself is never stored, only its hash.
import { PrismaPg } from '@prisma/adapter-pg';
import { authSecret } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { addGrader } from '../src/auth/add-grader.js';

const [email, ...nameParts] = process.argv.slice(2);
if (!email || nameParts.length === 0) {
  console.log('Usage: npm run grader:add -- someone@mun.ca "Grader A"');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
try {
  const result = await addGrader(prisma, authSecret(), email, nameParts.join(' '));
  const name = nameParts.join(' ').trim();
  const message = {
    created: `Added evaluator "${name}".`,
    converted: `Turned the existing (empty) account into evaluator "${name}".`,
    renamed: `This email was already an evaluator; display name is now "${name}".`,
  }[result];
  console.log(`${message} They can now log in and will see the grading screen.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  // Prisma hides the real reason (database down, wrong password, missing table) in the cause
  const cause = e instanceof Error ? (e.cause ?? (e as { meta?: unknown }).meta) : undefined;
  if (cause) console.error('Reason:', cause instanceof Error ? cause.message : JSON.stringify(cause));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
