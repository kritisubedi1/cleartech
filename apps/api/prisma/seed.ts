/**
 * Fills the database from question-bank/*.yaml. The YAML files in git are the real copy.
 *  - Adds or updates each question by its slug.
 *  - Adds each rubric version once. If a LOCKED rubric's YAML has changed, it stops with
 *    an error: make a new version instead, so pilot grades can always be reproduced.
 *  - Creates grader accounts from SEED_GRADERS="Name:email,Name:email".
 * Run: npm run db:seed
 */
import { config as loadDotenv } from 'dotenv';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Track, type RubricStatus } from '../src/generated/prisma/client.js';

loadDotenv({ path: [resolve(import.meta.dirname, '../.env'), resolve(import.meta.dirname, '../../../.env')], quiet: true });

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const BANK = resolve(import.meta.dirname, '../../../question-bank');

interface YamlCriterion {
  key: string; description: string; points: number;
  acceptablePhrasings: string[]; commonMisconceptions?: string[];
}
interface YamlRubric {
  version: number; status: RubricStatus; reviewer: string | null; maxScore: number;
  referenceAnswer: string; criteria: YamlCriterion[];
}
interface YamlQuestion {
  slug: string; track: Track; title: string; prompt: string; difficulty: number;
  timeLimitSec: number; keyTerms?: string[]; author?: string; rubrics: YamlRubric[];
}

function loadBank(): YamlQuestion[] {
  const out: YamlQuestion[] = [];
  for (const dir of readdirSync(BANK)) {
    const full = join(BANK, dir);
    if (!statSync(full).isDirectory()) continue;
    for (const f of readdirSync(full).filter((x) => x.endsWith('.yaml')))
      out.push(parse(readFileSync(join(full, f), 'utf8')));
  }
  return out;
}

const hash = (r: YamlRubric) =>
  createHash('sha256')
    .update(JSON.stringify({ maxScore: r.maxScore, referenceAnswer: r.referenceAnswer, criteria: r.criteria }))
    .digest('hex');

async function seedGraders() {
  const spec = process.env.SEED_GRADERS ?? 'Grader One:grader1@example.com,Grader Two:grader2@example.com';
  for (const pair of spec.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [displayName, email] = pair.split(':');
    await prisma.user.upsert({
      where: { email },
      create: { email, displayName, role: 'GRADER' },
      update: { displayName },
    });
  }
}

async function main() {
  await seedGraders();
  const bank = loadBank();
  let created = 0;

  for (const q of bank) {
    const question = await prisma.question.upsert({
      where: { slug: q.slug },
      create: {
        slug: q.slug, track: q.track, title: q.title, prompt: q.prompt.trim(),
        difficulty: q.difficulty, timeLimitSec: q.timeLimitSec, keyTerms: q.keyTerms ?? [],
        author: q.author?.trim() || null,
      },
      update: {
        track: q.track, title: q.title, prompt: q.prompt.trim(),
        difficulty: q.difficulty, timeLimitSec: q.timeLimitSec, keyTerms: q.keyTerms ?? [], isActive: true,
        author: q.author?.trim() || null,
      },
    });

    for (const r of q.rubrics) {
      const contentHash = hash(r);
      const existing = await prisma.rubric.findUnique({
        where: { questionId_version: { questionId: question.id, version: r.version } },
      });

      if (existing) {
        if (existing.contentHash !== contentHash) {
          if (existing.status === 'LOCKED')
            throw new Error(`${q.slug} rubric v${r.version} is LOCKED but its YAML changed. Add v${r.version + 1} instead.`);
          // Unlocked drafts may be edited: replace criteria.
          await prisma.rubricCriterion.deleteMany({ where: { rubricId: existing.id } });
          await prisma.rubric.update({
            where: { id: existing.id },
            data: {
              status: r.status, maxScore: r.maxScore, referenceAnswer: r.referenceAnswer.trim(), contentHash,
              criteria: { create: criteriaData(r) },
            },
          });
        } else if (existing.status !== r.status) {
          await prisma.rubric.update({
            where: { id: existing.id },
            data: { status: r.status, reviewedAt: r.status === 'LOCKED' ? new Date() : existing.reviewedAt },
          });
        }
        continue;
      }

      await prisma.rubric.create({
        data: {
          questionId: question.id, version: r.version, status: r.status, maxScore: r.maxScore,
          referenceAnswer: r.referenceAnswer.trim(), contentHash,
          reviewedAt: r.status === 'LOCKED' ? new Date() : null,
          criteria: { create: criteriaData(r) },
        },
      });
      created++;
    }
  }
  console.log(`Seeded ${bank.length} questions, ${created} new rubric versions.`);
}

function criteriaData(r: YamlRubric) {
  return r.criteria.map((c, i) => ({
    key: c.key, description: c.description, points: c.points, sortOrder: i,
    acceptablePhrasings: c.acceptablePhrasings, commonMisconceptions: c.commonMisconceptions ?? [],
  }));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
