/**
 * Manual (not CI) runner: grade the sample transcripts with the real Claude model.
 *
 *   USE_FAKE_PROVIDERS=false ANTHROPIC_API_KEY=... npm run grade:samples -w @cleartech/api
 *
 * Prints a review table and exits non-zero if any sample falls outside its expected range
 * or if the API fails after retries. Results are for teammate review before freezing prompt v1.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { ClaudeGrader } from './claude.grader.js';
import { stripFillers } from '../common/text/fillers.js';
import { normalizeGrade } from './normalize-grade.js';
import { env } from '../config/env.js';
import type { RubricForGrading } from './grading.types.js';

const here = dirname(fileURLToPath(import.meta.url));
const bankRoot = resolve(here, '../../../../question-bank');
const samplesPath = join(here, 'samples/grader-samples.json');
const outDir = resolve(here, '../../../../analysis/out/grader-samples');

interface Sample {
  id: string;
  questionSlug: string;
  track: string;
  label: string;
  transcript: string;
  expectedTotalMin: number;
  expectedTotalMax: number;
}

interface YamlQuestion {
  slug: string;
  prompt: string;
  rubrics: Array<{
    version: number;
    maxScore: number;
    criteria: Array<{
      key: string;
      description: string;
      points: number;
      acceptablePhrasings: string[];
      commonMisconceptions?: string[];
    }>;
  }>;
}

function loadQuestions(): Map<string, YamlQuestion> {
  const map = new Map<string, YamlQuestion>();
  for (const dir of readdirSync(bankRoot)) {
    const full = join(bankRoot, dir);
    try {
      for (const f of readdirSync(full).filter((x) => x.endsWith('.yaml'))) {
        const q = parse(readFileSync(join(full, f), 'utf8')) as YamlQuestion;
        map.set(q.slug, q);
      }
    } catch {
      // skip non-directories
    }
  }
  return map;
}

function toRubric(q: YamlQuestion): RubricForGrading {
  const r = q.rubrics[0];
  if (!r) throw new Error(`${q.slug}: no rubric`);
  return {
    questionPrompt: q.prompt.trim(),
    maxScore: r.maxScore,
    criteria: r.criteria.map((c) => ({
      key: c.key,
      description: c.description,
      points: c.points,
      acceptablePhrasings: c.acceptablePhrasings,
      commonMisconceptions: c.commonMisconceptions ?? [],
    })),
  };
}

async function main() {
  if (env().USE_FAKE_PROVIDERS) {
    console.error('Set USE_FAKE_PROVIDERS=false and provide ANTHROPIC_API_KEY to run real grading.');
    process.exit(1);
  }
  if (!env().ANTHROPIC_API_KEY) {
    console.error('ANTHROPIC_API_KEY is required.');
    process.exit(1);
  }

  const { samples } = JSON.parse(readFileSync(samplesPath, 'utf8')) as { samples: Sample[] };
  const questions = loadQuestions();
  const grader = new ClaudeGrader();
  const rows: Array<Record<string, unknown>> = [];
  let outOfRange = 0;
  let failures = 0;

  console.log(`Model: ${grader.modelName}  prompt: ${env().GRADER_PROMPT_VERSION}  samples: ${samples.length}\n`);
  console.log(
    [
      'id'.padEnd(28),
      'track'.padEnd(12),
      'score'.padEnd(8),
      'expected'.padEnd(10),
      'ok?'.padEnd(6),
      'latencyMs',
    ].join(' '),
  );

  for (const s of samples) {
    const q = questions.get(s.questionSlug);
    if (!q) {
      console.error(`Missing question ${s.questionSlug}`);
      failures++;
      continue;
    }
    const rubric = toRubric(q);
    const started = Date.now();
    try {
      const { output, raw } = await grader.grade({
        rubric,
        transcript: stripFillers(s.transcript),
      });
      const graded = normalizeGrade(rubric, output);
      const latencyMs = Date.now() - started;
      const inRange = graded.totalScore >= s.expectedTotalMin && graded.totalScore <= s.expectedTotalMax;
      if (!inRange) outOfRange++;

      const line = [
        s.id.padEnd(28),
        s.track.padEnd(12),
        `${graded.totalScore}/${graded.maxScore}`.padEnd(8),
        `${s.expectedTotalMin}-${s.expectedTotalMax}`.padEnd(10),
        (inRange ? 'yes' : 'NO').padEnd(6),
        String(latencyMs),
      ].join(' ');
      console.log(line);

      rows.push({
        id: s.id,
        track: s.track,
        label: s.label,
        questionSlug: s.questionSlug,
        totalScore: graded.totalScore,
        maxScore: graded.maxScore,
        expectedTotalMin: s.expectedTotalMin,
        expectedTotalMax: s.expectedTotalMax,
        inRange,
        latencyMs,
        model: grader.modelName,
        promptVersion: env().GRADER_PROMPT_VERSION,
        criteria: graded.criteria,
        rawUsage: (raw as { usage?: unknown })?.usage ?? null,
      });
    } catch (e) {
      failures++;
      console.error(`${s.id}: FAILED — ${e}`);
      rows.push({ id: s.id, track: s.track, error: String(e) });
    }
  }

  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, `results-${Date.now()}.json`);
  writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2));
  console.log(`\nWrote ${outFile}`);
  console.log(`Out of expected range: ${outOfRange}  API failures: ${failures}`);
  console.log('Next: have a teammate review the grades, then fill docs/decisions/0005-grader-prompt-v1.md');

  if (failures > 0 || outOfRange > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
