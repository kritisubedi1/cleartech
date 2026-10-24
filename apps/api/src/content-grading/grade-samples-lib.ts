/**
 * Shared helpers for manual sample grading runners (not used in CI).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { RubricForGrading } from './grading.types.js';

const here = dirname(fileURLToPath(import.meta.url));
export const bankRoot = resolve(here, '../../../../question-bank');
export const samplesPath = join(here, 'samples/grader-samples.json');
export const outDir = resolve(here, '../../../../analysis/out/grader-samples');

export interface Sample {
  id: string;
  questionSlug: string;
  track: string;
  label: string;
  transcript: string;
  expectedTotalMin: number;
  expectedTotalMax: number;
}

export interface SamplesFile {
  promptVersion?: string;
  notes?: string;
  consistencySampleIds?: string[];
  samples: Sample[];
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

export function loadSamplesFile(): SamplesFile {
  return JSON.parse(readFileSync(samplesPath, 'utf8')) as SamplesFile;
}

export function loadQuestions(): Map<string, YamlQuestion> {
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

export function toRubric(q: YamlQuestion): RubricForGrading {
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

export function requireRealGraderEnv(useFake: boolean, apiKey: string | undefined): void {
  if (useFake) {
    console.error('Set USE_FAKE_PROVIDERS=false and provide ANTHROPIC_API_KEY to run real grading.');
    process.exit(1);
  }
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY is required.');
    process.exit(1);
  }
}
