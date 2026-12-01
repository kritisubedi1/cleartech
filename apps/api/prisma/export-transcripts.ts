// Saves de-identified pilot transcripts to a folder outside the repo (the secure drive).
// See docs/data-export.md
//
//   npm run export:transcripts -- "/Volumes/SecureDrive/cleartech" --exclude P01,P02
//
// Transcripts are free text, so a participant may have said something that identifies them.
// This script removes what it can find by pattern (emails, MUN student numbers, phone numbers,
// links) and lists lines that look like a name ("my name is ...") for a person to check by hand.
// Read the review list before sharing the file with anyone.
import { config as loadDotenv } from 'dotenv';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

loadDotenv({
  path: [resolve(import.meta.dirname, '../.env'), resolve(import.meta.dirname, '../../../.env')],
  quiet: true,
});

const args = process.argv.slice(2);
const folder = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--exclude');
const excludeAt = args.indexOf('--exclude');
const exclude =
  excludeAt >= 0
    ? (args[excludeAt + 1] ?? '')
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : [];
if (!folder) {
  console.log(
    'Give the folder to save to, for example: -- "/Volumes/SecureDrive/cleartech" --exclude P01,P02',
  );
  process.exit(1);
}

const repoRoot = resolve(import.meta.dirname, '../../..');
const outDir = resolve(folder);
const rel = relative(repoRoot, outDir);
if (!(rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel))) {
  console.log('That folder is inside the repo. Pick a folder on the secure drive instead.');
  process.exit(1);
}

const REDACT: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]'],
  [/https?:\/\/\S+|\bwww\.\S+/gi, '[link]'],
  [/\b20\d{7}\b/g, '[student number]'],
  [/(\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone]'],
  [/\b([Mm]y name is|[Mm]y name's|I am called)\s+[A-Z][a-z]+/g, '$1 [name]'],
];
const NAME_HINT = /\b([Tt]his is|I'm|I am)\s+[A-Z][a-z]+/;

export function redact(text: string): string {
  return REDACT.reduce((t, [re, label]) => t.replace(re, label), text);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env().DATABASE_URL }),
});
const answers = await prisma.answer.findMany({
  where: { status: 'COMPLETE', transcript: { isNot: null } },
  select: {
    id: true,
    createdAt: true,
    transcript: { select: { text: true } },
    question: { select: { slug: true, title: true, track: true, prompt: true } },
    session: { select: { user: { select: { participantCode: true } } } },
  },
  orderBy: [{ createdAt: 'asc' }],
});
await prisma.$disconnect();

const kept = answers.filter((a) => !exclude.includes(a.session.user.participantCode ?? ''));
const review: string[] = [];
const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;
const csv = ['answer_id,participant,track,question_slug,transcript'];
const md = [
  '# ClearTech pilot transcripts (de-identified)',
  '',
  `Exported ${new Date().toISOString().slice(0, 10)}. ${kept.length} complete answers` +
    (exclude.length ? `, excluding ${exclude.join(', ')}.` : '.'),
  'Participants are shown by code only. Emails, student numbers, phone numbers and links were removed.',
  '',
];

for (const a of kept) {
  const code = a.session.user.participantCode ?? 'unknown';
  const text = redact(a.transcript!.text.trim());
  if (NAME_HINT.test(text))
    review.push(`${code} ${a.question.slug} (answer ${a.id}): ${text.match(NAME_HINT)![0]}`);
  csv.push(
    [a.id, code, a.question.track, a.question.slug, text].map((v) => csvCell(String(v))).join(','),
  );
  md.push(
    `## ${code} · ${a.question.title}`,
    '',
    `Track: ${a.question.track} · Answer: ${a.id}`,
    '',
    `> ${a.question.prompt.trim()}`,
    '',
    text,
    '',
  );
}

const date = new Date().toISOString().slice(0, 10);
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `transcripts-${date}.csv`), csv.join('\n') + '\n');
writeFileSync(join(outDir, `transcripts-${date}.md`), md.join('\n'));
console.log(`Saved transcripts-${date}.csv and transcripts-${date}.md (${kept.length} answers)`);
if (review.length) {
  console.log(`\nCheck these by hand before sharing (they may contain a name):`);
  for (const r of review) console.log(`  ${r}`);
} else {
  console.log('No "my name is ..." style lines found. Still skim the file once before sharing it.');
}
