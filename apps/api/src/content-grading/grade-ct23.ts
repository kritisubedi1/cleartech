/**
 * CT-33: grade the five CT-23 practice answers with the real AI grader, several times each.
 * Manual, not CI. Uses the same grader, prompt version and locked rubrics as the app.
 *
 *   npm run grade:ct23                 # 5 runs per answer
 *   CT23_RUNS=3 npm run grade:ct23
 *
 * Writes analysis/ct23/ai-scores.csv (answer_id, criterion_key, run, points).
 * Then: python analysis/ct23_agreement.py
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ClaudeGrader } from './claude.grader.js';
import { stripFillers } from '../common/text/fillers.js';
import { normalizeGrade } from './normalize-grade.js';
import { env } from '../config/env.js';
import { loadQuestions, requireRealGraderEnv, toRubric } from './grade-samples-lib.js';

const ct23Dir = resolve(import.meta.dirname, '../../../../analysis/ct23');

interface PracticeAnswer {
  id: string;
  questionSlug: string;
  title: string;
  transcript: string;
}

async function main() {
  const cfg = env();
  requireRealGraderEnv(cfg.USE_FAKE_PROVIDERS, cfg.ANTHROPIC_API_KEY);
  const runs = Number(process.env.CT23_RUNS ?? 5);

  const { answers } = JSON.parse(readFileSync(join(ct23Dir, 'practice-answers.json'), 'utf8')) as {
    answers: PracticeAnswer[];
  };
  const questions = loadQuestions();
  const grader = new ClaudeGrader();
  const lines = ['answer_id,criterion_key,run,points'];

  console.log(`Model: ${grader.modelName}  prompt: ${cfg.GRADER_PROMPT_VERSION}  runs: ${runs}\n`);
  for (const a of answers) {
    const q = questions.get(a.questionSlug);
    if (!q) throw new Error(`Missing question ${a.questionSlug}`);
    const rubric = toRubric(q);
    const totals: number[] = [];
    for (let run = 1; run <= runs; run++) {
      const { output } = await grader.grade({ rubric, transcript: stripFillers(a.transcript) });
      const graded = normalizeGrade(rubric, output);
      for (const c of graded.criteria) lines.push(`${a.id},${c.key},${run},${c.pointsAwarded}`);
      totals.push(graded.totalScore);
    }
    console.log(`${a.id} ${a.title.padEnd(22)} totals per run: ${totals.join(', ')} / ${rubric.maxScore}`);
  }

  const outFile = join(ct23Dir, 'ai-scores.csv');
  writeFileSync(outFile, lines.join('\n') + '\n');
  console.log(`\nWrote ${outFile}\nNext: python analysis/ct23_agreement.py`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
