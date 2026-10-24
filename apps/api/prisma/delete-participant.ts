// Deletes one participant's data when they withdraw from the pilot
// (see docs/data-retention.md). Run it without --yes first to see what will go.
//
//   npm run privacy:delete-participant -w @cleartech/api -- P07
//   npm run privacy:delete-participant -w @cleartech/api -- P07 --yes
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { deleteParticipant } from '../src/participants/delete-participant.js';

loadDotenv({
  path: [resolve(import.meta.dirname, '../.env'), resolve(import.meta.dirname, '../../../.env')],
  quiet: true,
});

const code = process.argv
  .slice(2)
  .find((a) => !a.startsWith('--'))
  ?.trim()
  .toUpperCase();
if (!code || !/^P\d+$/.test(code)) {
  console.log('Give the participant code, for example: -- P07');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
const result = await deleteParticipant(prisma, code, {
  confirm: process.argv.includes('--yes'),
  audioRoot: process.env.AUDIO_STORAGE_DIR ?? './storage/audio',
});
await prisma.$disconnect();

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
switch (result.status) {
  case 'NOT_FOUND':
    console.log(`No participant with code ${code}. Nothing was deleted.`);
    process.exit(1);
  case 'NOT_A_PARTICIPANT':
    console.log(`${code} is a ${result.role}, not a participant. Nothing was deleted.`);
    process.exit(1);
  default: {
    const summary = `${count(result.sessions, 'session')}, ${count(result.answers, 'answer')}, ${count(result.audioFiles, 'audio file')}`;
    if (result.status === 'PREVIEW') {
      console.log(`${code} has ${summary}.`);
      console.log('Run again with --yes to delete them, with their transcripts, grades and login.');
    } else {
      console.log(`Deleted ${code}: ${summary}, with their transcripts, grades and login.`);
      console.log('Write the date and code in the session log.');
    }
  }
}
