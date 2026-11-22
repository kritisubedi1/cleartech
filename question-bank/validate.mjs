#!/usr/bin/env node
// Validates every question-bank YAML file. Run: npm run bank:validate
// CI runs this on every PR, so a broken rubric can never reach main.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = dirname(fileURLToPath(import.meta.url));
const TRACK_DIRS = { dsa: 'DSA', complexity: 'COMPLEXITY', ood: 'OOD', systems: 'SYSTEMS' };
const STATUSES = ['DRAFT', 'IN_REVIEW', 'LOCKED', 'RETIRED'];
const errors = [];
const warnings = [];
const slugs = new Set();
const perTrack = { DSA: 0, COMPLEXITY: 0, OOD: 0, SYSTEMS: 0 };
const lockedPerTrack = { DSA: 0, COMPLEXITY: 0, OOD: 0, SYSTEMS: 0 };

for (const [dir, track] of Object.entries(TRACK_DIRS)) {
  const full = join(root, dir);
  if (!statSync(full, { throwIfNoEntry: false })) continue;
  for (const file of readdirSync(full).filter((f) => f.endsWith('.yaml'))) {
    const where = `${dir}/${file}`;
    const err = (m) => errors.push(`${where}: ${m}`);
    let q;
    try {
      q = parse(readFileSync(join(full, file), 'utf8'));
    } catch (e) {
      err(`invalid YAML - ${e.message}`);
      continue;
    }
    for (const f of ['slug', 'track', 'title', 'prompt', 'difficulty', 'timeLimitSec', 'author', 'rubrics'])
      if (q[f] === undefined || q[f] === null) err(`missing field "${f}"`);
    if (q.slug !== basename(file, '.yaml')) err(`slug "${q.slug}" must match file name`);
    if (slugs.has(q.slug)) err(`duplicate slug "${q.slug}"`);
    slugs.add(q.slug);
    if (q.track !== track) err(`track "${q.track}" does not match folder "${dir}" (${track})`);
    if (![1, 2, 3].includes(q.difficulty)) err('difficulty must be 1, 2 or 3');
    if (!Array.isArray(q.keyTerms) || q.keyTerms.length === 0)
      warnings.push(`${where}: no keyTerms (needed for the transcription accuracy check)`);
    perTrack[track]++;

    const versions = new Set();
    for (const r of q.rubrics ?? []) {
      const rv = `rubric v${r.version}`;
      if (!Number.isInteger(r.version) || r.version < 1) err(`${rv}: version must be a positive integer`);
      if (versions.has(r.version)) err(`${rv}: duplicate version`);
      versions.add(r.version);
      if (!STATUSES.includes(r.status)) err(`${rv}: status must be one of ${STATUSES.join(', ')}`);
      if (r.status === 'LOCKED' && !r.reviewer) err(`${rv}: LOCKED rubric needs a reviewer`);
      if (r.status === 'LOCKED') lockedPerTrack[track]++;
      if (!r.referenceAnswer) err(`${rv}: missing referenceAnswer`);
      const keys = new Set();
      let sum = 0;
      for (const c of r.criteria ?? []) {
        if (!c.key || !c.description) err(`${rv}: criterion missing key/description`);
        if (keys.has(c.key)) err(`${rv}: duplicate criterion key "${c.key}"`);
        keys.add(c.key);
        if (!Number.isInteger(c.points) || c.points <= 0) err(`${rv}/${c.key}: points must be a positive integer`);
        sum += c.points ?? 0;
        if (!Array.isArray(c.acceptablePhrasings) || c.acceptablePhrasings.length < 2)
          err(`${rv}/${c.key}: needs at least 2 acceptablePhrasings (proposal requirement)`);
      }
      if ((r.criteria ?? []).length === 0) err(`${rv}: no criteria`);
      if (sum !== r.maxScore) err(`${rv}: criteria points sum to ${sum} but maxScore is ${r.maxScore}`);
    }
  }
}

for (const [t, n] of Object.entries(perTrack))
  if (n < 6) warnings.push(`track ${t}: ${n} questions (target 6-8)`);

console.log(`Questions per track: ${JSON.stringify(perTrack)}  (total ${slugs.size}, target 25-30)`);
console.log(`LOCKED rubrics per track: ${JSON.stringify(lockedPerTrack)}`);
warnings.forEach((w) => console.warn(`WARN  ${w}`));
errors.forEach((e) => console.error(`ERROR ${e}`));
if (errors.length) {
  console.error(`\n${errors.length} error(s).`);
  process.exit(1);
}
console.log('Question bank OK.');
