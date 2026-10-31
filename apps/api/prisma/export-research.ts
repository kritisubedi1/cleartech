// Saves the research export to a folder outside the repo (the secure drive).
// See docs/data-export.md
//
//   npm run export:research -- "/Volumes/SecureDrive/cleartech"
import { config as loadDotenv } from 'dotenv';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { toCsv } from '../src/human-grading/export-csv.js';
import {
  answerRows,
  criterionScoreRows,
  findPersonalData,
} from '../src/human-grading/research-export.js';

loadDotenv({
  path: [resolve(import.meta.dirname, '../.env'), resolve(import.meta.dirname, '../../../.env')],
  quiet: true,
});

const repoRoot = resolve(import.meta.dirname, '../../..');
const arg = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!arg) {
  console.log('Give the folder to save to, for example: -- "/Volumes/SecureDrive/cleartech"');
  process.exit(1);
}
const outDir = resolve(arg);
// don't save inside the repo so it can't get committed by mistake.
// on Windows a folder on another drive gives an absolute path here, which is fine
const rel = relative(repoRoot, outDir);
const outside = rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel);
if (!outside) {
  console.log('That folder is inside the repo. Pick a folder on the secure drive instead.');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env().DATABASE_URL }),
}) as unknown as PrismaService;

const date = new Date().toISOString().slice(0, 10);
const files = {
  [`criterion-scores-${date}.csv`]: toCsv(await criterionScoreRows(prisma)),
  [`answers-${date}.csv`]: toCsv(await answerRows(prisma)),
};
await (prisma as unknown as PrismaClient).$disconnect();

// check both files first and save nothing if something is wrong
let problems = 0;
for (const [name, csv] of Object.entries(files)) {
  for (const p of findPersonalData(csv)) {
    console.log(`${name}: ${p}`);
    problems++;
  }
}
if (problems > 0) {
  console.log('Nothing was saved. Fix the problems above first.');
  process.exit(1);
}

if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
for (const [name, csv] of Object.entries(files)) {
  const rows = csv ? csv.trimEnd().split('\n').length - 1 : 0;
  writeFileSync(join(outDir, name), csv);
  console.log(`Saved ${name} (${rows} rows)`);
}
console.log('No emails, names or audio found. Keep these files on the secure drive only.');
