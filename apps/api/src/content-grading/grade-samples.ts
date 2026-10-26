/**
 * Manual (not CI) runner: grade the sample transcripts with the real Claude model.
 *
 *   USE_FAKE_PROVIDERS=false ANTHROPIC_API_KEY=... npm run grade:samples -w @cleartech/api
 *
 * Prints a review table and exits non-zero if any sample falls outside its expected range
 * or if the API fails after retries. Results are for CT-20 / prompt freeze review.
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
} from './grade-samples-lib.js';

async function main() {
  const cfg = env();
  requireRealGraderEnv(cfg.USE_FAKE_PROVIDERS, cfg.ANTHROPIC_API_KEY);

  const { samples } = loadSamplesFile();
  const questions = loadQuestions();
  const grader = new ClaudeGrader();
  const rows: Array<Record<string, unknown>> = [];
  let outOfRange = 0;
  let failures = 0;

  console.log(
    `Model: ${grader.modelName}  prompt: ${cfg.GRADER_PROMPT_VERSION}  samples: ${samples.length}\n`,
  );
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
      const inRange =
        graded.totalScore >= s.expectedTotalMin && graded.totalScore <= s.expectedTotalMax;
      if (!inRange) outOfRange++;

      console.log(
        [
          s.id.padEnd(28),
          s.track.padEnd(12),
          `${graded.totalScore}/${graded.maxScore}`.padEnd(8),
          `${s.expectedTotalMin}-${s.expectedTotalMax}`.padEnd(10),
          (inRange ? 'yes' : 'NO').padEnd(6),
          String(latencyMs),
        ].join(' '),
      );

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
        promptVersion: cfg.GRADER_PROMPT_VERSION,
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
  console.log('Next: paste the table into docs/grading-evaluation.md and note failure cases.');

  if (failures > 0 || outOfRange > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
