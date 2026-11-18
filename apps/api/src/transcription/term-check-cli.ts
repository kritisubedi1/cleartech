/**
 * CT-21: how well does transcription handle technical terms and different accents?
 *
 *   npm run transcribe:check -- recording.m4a script.txt "Speaker A"
 *
 * Sends one recording to AssemblyAI twice, once without key terms and once with the
 * question-bank key terms (what the app sends), then compares each transcript with the
 * script the speaker read. Prints the word error rate and every technical term that came
 * out wrong, and saves a report to analysis/out/ct21/ (not in git).
 *
 * Uses real transcription credits (2 jobs per recording). Both provider copies are deleted
 * afterwards. The recording itself stays on this computer.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parse } from 'yaml';
import { env } from '../config/env.js';
import { AssemblyAiProvider } from './assemblyai.provider.js';
import { transcriptionKeyTerms } from './spoken-terms.js';
import { compare, type RunSummary } from './term-check.js';

const here = import.meta.dirname;
const bankRoot = resolve(here, '../../../../question-bank');
const outDir = resolve(here, '../../../../analysis/out/ct21');

function bankKeyTerms(): string[] {
  const terms: string[] = [];
  for (const dir of readdirSync(bankRoot)) {
    const full = join(bankRoot, dir);
    if (!statSync(full).isDirectory()) continue;
    for (const f of readdirSync(full).filter((x) => x.endsWith('.yaml'))) {
      const q = parse(readFileSync(join(full, f), 'utf8')) as { keyTerms?: string[] };
      terms.push(...(q.keyTerms ?? []));
    }
  }
  return transcriptionKeyTerms(terms);
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function printRun(name: string, r: RunSummary) {
  console.log(`\n== ${name} ==`);
  console.log(
    `Word error rate: ${pct(r.wer.wer)} of ${r.wer.words} words ` +
      `(${r.wer.substitutions} wrong, ${r.wer.deletions} missing, ${r.wer.insertions} extra)`,
  );
  console.log(`Technical terms correct: ${r.termsCorrect} of ${r.termsExpected}`);
  for (const t of r.terms.filter((t) => t.correct < t.expected))
    console.log(`  - "${t.term}" heard as: ${t.heardAs.map((h) => `"${h}"`).join(', ')}`);
}

function markdown(
  label: string,
  file: string,
  model: string,
  plain: RunSummary,
  boosted: RunSummary,
) {
  const row = (name: string, r: RunSummary) =>
    `| ${name} | ${pct(r.wer.wer)} | ${r.wer.substitutions} / ${r.wer.deletions} / ${r.wer.insertions} | ${r.termsCorrect} of ${r.termsExpected} |`;
  const misses = (r: RunSummary) =>
    r.terms
      .filter((t) => t.correct < t.expected)
      .map(
        (t) =>
          `- "${t.term}" (${t.correct}/${t.expected}) heard as ${t.heardAs.map((h) => `"${h}"`).join(', ')}`,
      )
      .join('\n') || '- none';
  return `# CT-21 result: ${label}

- Recording: \`${file}\`
- Date: ${new Date().toISOString().slice(0, 10)}
- Model: \`${model}\`

| Run | Word error rate | Wrong / missing / extra | Technical terms correct |
|---|---|---|---|
${row('Without key terms', plain)}
${row('With key terms (as in the app)', boosted)}

## Terms missed without key terms
${misses(plain)}

## Terms missed with key terms
${misses(boosted)}
`;
}

async function main() {
  const [audio, scriptFile, ...labelParts] = process.argv.slice(2);
  if (!audio || !scriptFile || labelParts.length === 0) {
    console.log('Usage: npm run transcribe:check -- recording.m4a script.txt "Speaker A"');
    console.log('Save the script from Word as Plain Text (.txt) first.');
    process.exit(1);
  }
  const label = labelParts.join(' ').trim();
  if (!scriptFile.endsWith('.txt')) {
    console.log('The script must be a .txt file. In Word: File > Save As > Plain Text.');
    process.exit(1);
  }
  const cfg = env();
  if (!cfg.ASSEMBLYAI_API_KEY) {
    console.log('ASSEMBLYAI_API_KEY is missing from .env.');
    process.exit(1);
  }

  // npm runs this from apps/api, so read relative paths from the folder the user typed the command in
  const from = process.env.INIT_CWD ?? process.cwd();
  const script = readFileSync(resolve(from, scriptFile), 'utf8');
  const terms = bankKeyTerms();
  const provider = new AssemblyAiProvider();
  const filePath = resolve(from, audio);

  console.log(`Transcribing ${basename(filePath)} twice with ${cfg.ASSEMBLYAI_SPEECH_MODEL}...`);
  const jobs: string[] = [];
  try {
    // remember each job as soon as it exists, so it is deleted even if a later step fails
    const track = async (id: string | null) => {
      if (id && !jobs.includes(id)) jobs.push(id);
    };
    const plainT = await provider.transcribe({ filePath, keyTerms: [], onJob: track });
    const boostedT = await provider.transcribe({ filePath, keyTerms: terms, onJob: track });

    const plain = compare(script, plainT.text, terms);
    const boosted = compare(script, boostedT.text, terms);
    printRun('Without key terms', plain);
    printRun('With key terms (as in the app)', boosted);

    mkdirSync(outDir, { recursive: true });
    const stem = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    writeFileSync(
      join(outDir, `${stem}.md`),
      markdown(label, basename(filePath), cfg.ASSEMBLYAI_SPEECH_MODEL, plain, boosted),
    );
    writeFileSync(
      join(outDir, `${stem}.json`),
      JSON.stringify(
        {
          label,
          recording: basename(filePath),
          model: cfg.ASSEMBLYAI_SPEECH_MODEL,
          plain,
          boosted,
          transcripts: { plain: plainT.text, boosted: boostedT.text },
        },
        null,
        2,
      ),
    );
    console.log(`\nSaved: analysis/out/ct21/${stem}.md`);
  } finally {
    // don't leave copies with the provider
    for (const id of jobs)
      await provider
        .deleteJob?.(id)
        .catch(() =>
          console.log(
            `Could not delete provider job ${id}; delete it in the AssemblyAI dashboard.`,
          ),
        );
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
