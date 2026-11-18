// Makes a MUN email the research admin. An admin can grade like an evaluator and can also
// open the Results page, which shows AI scores for answers both graders have finished.
//
//   npm run admin:add -- someone@mun.ca "Research lead"
//
// Give this to someone who is not grading, or only open Results after your own grading is done.
import { PrismaPg } from '@prisma/adapter-pg';
import { authSecret } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { addGrader } from '../src/auth/add-grader.js';

const [email, ...nameParts] = process.argv.slice(2);
if (!email || nameParts.length === 0) {
  console.log('Usage: npm run admin:add -- someone@mun.ca "Research lead"');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
try {
  const result = await addGrader(prisma, authSecret(), email, nameParts.join(' '), 'ADMIN');
  const name = nameParts.join(' ').trim();
  console.log(
    result === 'renamed'
      ? `This email was already an evaluator; it is now admin "${name}".`
      : `Added admin "${name}". They can log in and open the Results page.`,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  // Prisma hides the real reason (database down, wrong password, missing table) in the cause
  const cause = e instanceof Error ? (e.cause ?? (e as { meta?: unknown }).meta) : undefined;
  if (cause) console.error('Reason:', cause instanceof Error ? cause.message : JSON.stringify(cause));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
