// Deletes one participant's data when they withdraw from the pilot
// (see docs/data-retention.md). Run it without --yes first to see what will go.
//
//   npm run privacy:delete-participant -w @cleartech/api -- P07
//   npm run privacy:delete-participant -w @cleartech/api -- P07 --yes
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import {
  deleteParticipant,
  type DeleteParticipantResult,
} from '../src/participants/delete-participant.js';
import { AssemblyAiProvider } from '../src/transcription/assemblyai.provider.js';
import { FakeTranscriptionProvider } from '../src/transcription/fake.provider.js';
import { TranscriptionError } from '../src/transcription/transcription-error.js';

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

const config = env();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
});
const provider = config.USE_FAKE_TRANSCRIPTION
  ? new FakeTranscriptionProvider()
  : new AssemblyAiProvider();
let result: DeleteParticipantResult;
try {
  result = await deleteParticipant(prisma, code, {
    confirm: process.argv.includes('--yes'),
    audioRoot: config.AUDIO_STORAGE_DIR,
    deleteProviderCopy: (jobId) => provider.deleteJob(jobId),
  });
} catch (e) {
  if (!(e instanceof TranscriptionError)) throw e;
  console.log('Could not delete a copy held by AssemblyAI. Nothing was deleted; try again later.');
  await prisma.$disconnect();
  process.exit(1);
}
await prisma.$disconnect();

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
switch (result.status) {
  case 'NOT_FOUND':
    console.log(`No participant with code ${code}. Nothing was deleted.`);
    process.exit(1);
  case 'NOT_A_PARTICIPANT':
    console.log(`${code} is a ${result.role}, not a participant. Nothing was deleted.`);
    process.exit(1);
  default: {
    const summary = `${count(result.sessions, 'session')}, ${count(result.answers, 'answer')}, ${count(result.audioFiles, 'audio file')}, ${count(result.providerCopies, 'AssemblyAI copy', 'AssemblyAI copies')}`;
    if (result.status === 'PREVIEW') {
      console.log(`${code} has ${summary}.`);
      console.log('Run again with --yes to delete them, with their transcripts, grades and login.');
    } else {
      console.log(`Deleted ${code}: ${summary}, with their transcripts, grades and login.`);
      console.log('Write the date and code in the session log.');
    }
  }
}
