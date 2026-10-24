/**
 * CT-20 consistency check: grade selected sample transcripts repeatedly.
 *
 *   USE_FAKE_PROVIDERS=false ANTHROPIC_API_KEY=... npm run grade:consistency -w @cleartech/api
 *
 * Default: 10 transcripts × 5 runs (override with CONSISTENCY_RUNS=N).
 * Writes JSON under analysis/out/grader-samples/ (gitignored) and prints score spread.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ClaudeGrader } from './claude.grader.js';
import { stripFillers } from '../common/text/fillers.js';
import { normalizeGrade } from './normalize-grade.js';
import { env } from '../config/env.js';
import {
  loadQuestions,
  loadSamplesFile,
  outDir,
  requireRealGraderEnv,
  toRubric,
  type Sample,
} from './grade-samples-lib.js';

const DEFAULT_RUNS = 5;

function pickConsistencySamples(all: Sample[], ids: string[] | undefined): Sample[] {
  if (ids?.length) {
    const byId = new Map(all.map((s) => [s.id, s]));
    const picked = ids.map((id) => {
      const s = byId.get(id);
      if (!s) throw new Error(`consistencySampleIds: unknown id ${id}`);
      return s;
    });
    if (picked.length !== 10) {
      console.warn(`Expected 10 consistency samples, got ${picked.length}`);
    }
    return picked;
  }
  // Fallback: first fully-correct + first misconception per track, then fill
  const preferred = all.filter((s) =>
    ['fully-correct', 'fluent-but-wrong', 'self-corrected', 'partial', 'hesitant-but-correct'].includes(
      s.label,
    ),
  );
  return preferred.slice(0, 10);
}

function summarize(scores: number[]) {
  const sorted = [...scores].sort((a, b) => a - b);
  const min = sorted[0]!;
  const max = sorted[sorted.length - 1]!;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const unique = new Set(scores).size;
  return { min, max, mean: Math.round(mean * 100) / 100, spread: max - min, unique };
}

async function main() {
  const cfg = env();
  requireRealGraderEnv(cfg.USE_FAKE_PROVIDERS, cfg.ANTHROPIC_API_KEY);

  const runs = Math.max(1, Number(process.env.CONSISTENCY_RUNS ?? DEFAULT_RUNS) || DEFAULT_RUNS);
  const file = loadSamplesFile();
  const samples = pickConsistencySamples(file.samples, file.consistencySampleIds);
  const questions = loadQuestions();
  const grader = new ClaudeGrader();

  console.log(
    `Consistency: ${samples.length} transcripts × ${runs} runs  model=${grader.modelName}  prompt=${cfg.GRADER_PROMPT_VERSION}\n`,
  );

  const perSample: Array<{
    id: string;
    track: string;
    label: string;
    expectedTotalMin: number;
    expectedTotalMax: number;
    scores: number[];
    latenciesMs: number[];
    summary: ReturnType<typeof summarize>;
    alwaysInRange: boolean;
  }> = [];

  let apiFailures = 0;

  for (const s of samples) {
    const q = questions.get(s.questionSlug);
    if (!q) {
      console.error(`Missing question ${s.questionSlug}`);
      apiFailures++;
      continue;
    }
    const rubric = toRubric(q);
    const scores: number[] = [];
    const latenciesMs: number[] = [];

    for (let i = 0; i < runs; i++) {
      const started = Date.now();
      try {
        const { output } = await grader.grade({
          rubric,
          transcript: stripFillers(s.transcript),
        });
        const graded = normalizeGrade(rubric, output);
        scores.push(graded.totalScore);
        latenciesMs.push(Date.now() - started);
        process.stdout.write('.');
      } catch (e) {
        apiFailures++;
        console.error(`\n${s.id} run ${i + 1}: FAILED — ${e}`);
      }
    }
    process.stdout.write('\n');

    if (scores.length === 0) continue;
    const summary = summarize(scores);
    const alwaysInRange = scores.every(
      (sc) => sc >= s.expectedTotalMin && sc <= s.expectedTotalMax,
    );
    perSample.push({
      id: s.id,
      track: s.track,
      label: s.label,
      expectedTotalMin: s.expectedTotalMin,
      expectedTotalMax: s.expectedTotalMax,
      scores,
      latenciesMs,
      summary,
      alwaysInRange,
    });

    console.log(
      `${s.id.padEnd(28)} scores=[${scores.join(', ')}]  spread=${summary.spread}  unique=${summary.unique}  inRange=${alwaysInRange ? 'yes' : 'NO'}`,
    );
  }

  const spreads = perSample.map((p) => p.summary.spread);
  const maxSpread = spreads.length ? Math.max(...spreads) : 0;
  const meanSpread =
    spreads.length === 0 ? 0 : Math.round((spreads.reduce((a, b) => a + b, 0) / spreads.length) * 100) / 100;

  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, `consistency-${Date.now()}.json`);
  writeFileSync(
    outFile,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        model: grader.modelName,
        promptVersion: cfg.GRADER_PROMPT_VERSION,
        runs,
        maxSpread,
        meanSpread,
        apiFailures,
        perSample,
      },
      null,
      2,
    ),
  );

  console.log(`\nWrote ${outFile}`);
  console.log(`Mean score spread: ${meanSpread}  Max spread: ${maxSpread}  API failures: ${apiFailures}`);
  console.log('Paste the per-sample lines into docs/grading-evaluation.md (Consistency section).');

  if (apiFailures > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
