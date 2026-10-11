// Deletes all login data after the study (see docs/data-retention.md).
// Research data (participant codes, transcripts, scores) stays.
//
//   npm run privacy:delete-logins -w @cleartech/api -- --yes
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

loadDotenv({
  path: [resolve(import.meta.dirname, '../.env'), resolve(import.meta.dirname, '../../../.env')],
  quiet: true,
});

if (!process.argv.includes('--yes')) {
  console.log('This permanently deletes every login account, code and session.');
  console.log('Research data is kept. Run again with --yes to continue.');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const [sessions, codes, accounts] = await prisma.$transaction([
  prisma.authSession.deleteMany(),
  prisma.loginCode.deleteMany(),
  prisma.loginAccount.deleteMany(),
]);
const participants = await prisma.user.count({ where: { role: 'PARTICIPANT' } });
console.log(
  `Deleted ${accounts.count} login accounts, ${codes.count} codes, ${sessions.count} sessions.`,
);
console.log(`Kept ${participants} participants (research data is unchanged).`);
await prisma.$disconnect();
