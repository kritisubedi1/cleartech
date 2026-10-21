/**
 * CT-22: the core claim of the project is that HOW a student speaks (delivery) can never
 * change WHAT they are scored on (technical content). architecture.spec.ts stops the two
 * pipelines importing each other; these tests check the data itself.
 *
 * The answer row we hand to the content grader is deliberately "poisoned" with delivery
 * data (odd sentinel numbers in the metrics and word timings). If any of it ever reaches
 * the grader or the prompt, these tests fail.
 */
import { ContentGradingService } from './content-grading/content-grading.service.js';
import { buildGradingUserPrompt, GRADING_SYSTEM_PROMPT } from './content-grading/grading-prompt.js';
import type { ContentGrader, RubricForGrading } from './content-grading/grading.types.js';
import type { PrismaService } from './prisma/prisma.service.js';

vi.mock('./config/env.js', () => ({ env: () => ({ GRADER_PROMPT_VERSION: 'test' }) }));

// numbers that would never appear in a rubric or transcript by chance
const SENTINELS = ['987.6', '4242', '3131', '8765432', '55555', '0.4321'];

const RUBRIC_ROW = {
  maxScore: 3,
  criteria: [
    {
      id: 'c1',
      key: 'approach',
      description: 'Uses slow and fast pointers',
      points: 2,
      acceptablePhrasings: ['slow and fast pointer', 'Floyd cycle detection'],
      commonMisconceptions: ['compare node values'],
    },
    {
      id: 'c2',
      key: 'complexity',
      description: 'O(n) time, O(1) space',
      points: 1,
      acceptablePhrasings: ['linear time', 'constant space'],
      commonMisconceptions: [],
    },
  ],
};

interface Delivery {
  wordsPerMinute: number;
  fillerCount: number;
  pauseCount: number;
  speakingTimeMs: number;
  wordStartMs: number;
  confidence: number;
}

function answerRow(text: string, d: Delivery) {
  return {
    id: 'a1',
    rubricId: 'r1',
    question: { prompt: 'How do you detect a cycle in a linked list?' },
    rubric: RUBRIC_ROW,
    transcript: {
      text,
      confidence: d.confidence,
      words: [
        { text: 'so', start: d.wordStartMs, end: d.wordStartMs + 300, confidence: d.confidence },
      ],
    },
    // A leak path we want to catch: the row has delivery data even if nobody asked for it.
    deliveryMetrics: {
      wordsPerMinute: d.wordsPerMinute,
      fillerCount: d.fillerCount,
      pauseCount: d.pauseCount,
      longPauseCount: d.pauseCount,
      speakingTimeMs: d.speakingTimeMs,
      observations: [`You spoke at ${d.wordsPerMinute} words per minute.`],
    },
  };
}

const SENTINEL_DELIVERY: Delivery = {
  wordsPerMinute: 987.6,
  fillerCount: 4242,
  pauseCount: 3131,
  speakingTimeMs: 8765432,
  wordStartMs: 55555,
  confidence: 0.4321,
};

/** A grader whose score depends on everything it receives, so any extra input changes the grade. */
class RecordingGrader implements ContentGrader {
  readonly modelName = 'recording-grader';
  readonly inputs: Array<{ rubric: RubricForGrading; transcript: string }> = [];

  async grade(input: { rubric: RubricForGrading; transcript: string }) {
    this.inputs.push(input);
    const seed = [...JSON.stringify(input)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    return {
      output: {
        criteria: input.rubric.criteria.map((c, i) => ({
          key: c.key,
          pointsAwarded: ((seed >> i) & 1) === 1 ? c.points : 0,
          justification: `seed ${seed}`,
          evidenceQuote: null,
        })),
      },
      raw: { seed },
    };
  }
}

function setup(row: ReturnType<typeof answerRow>) {
  const findUniqueOrThrow = vi.fn().mockResolvedValue(row);
  const create = vi.fn().mockResolvedValue({});
  const tx = { contentGrade: { deleteMany: vi.fn(), create } };
  const prisma = {
    answer: { findUniqueOrThrow },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<void>) => fn(tx)),
  };
  const grader = new RecordingGrader();
  const service = new ContentGradingService(prisma as unknown as PrismaService, grader);
  return { service, grader, create, findUniqueOrThrow };
}

/** The saved grade without fields that change on every run. */
function savedGrade(create: ReturnType<typeof vi.fn>) {
  const { latencyMs: _latency, ...rest } = create.mock.calls[0][0].data;
  return rest;
}

describe('technical grading never sees delivery data', () => {
  const TRANSCRIPT = 'Um, so I would uh use a slow and fast pointer, erm, which is linear time.';

  it('does not ask the database for delivery metrics', async () => {
    const s = setup(answerRow(TRANSCRIPT, SENTINEL_DELIVERY));
    await s.service.gradeAnswer('a1');
    const include = s.findUniqueOrThrow.mock.calls[0][0].include;
    expect(include).not.toHaveProperty('deliveryMetrics');
  });

  it('sends the grader no delivery numbers, word timings or confidence', async () => {
    const s = setup(answerRow(TRANSCRIPT, SENTINEL_DELIVERY));
    await s.service.gradeAnswer('a1');
    const input = s.grader.inputs[0];
    const sent = JSON.stringify(input);
    for (const n of SENTINELS) expect(sent).not.toContain(n);
    expect(sent).not.toMatch(/wordsPerMinute|fillerCount|pauseCount|speakingTime|confidence/);

    // the real prompt built from that input is clean too
    const prompt = `${GRADING_SYSTEM_PROMPT}\n${buildGradingUserPrompt(input.rubric, input.transcript)}`;
    for (const n of SENTINELS) expect(prompt).not.toContain(n);
    expect(prompt).not.toMatch(/words per minute|\bwpm\b|long pause|speaking time/i);
  });

  it('removes filler words before grading but keeps the content', async () => {
    const s = setup(answerRow(TRANSCRIPT, SENTINEL_DELIVERY));
    await s.service.gradeAnswer('a1');
    const sentTranscript = s.grader.inputs[0].transcript;
    expect(sentTranscript).not.toMatch(/\b(um|uh|erm)\b/i);
    expect(sentTranscript).toContain('slow and fast pointer');
    expect(sentTranscript).toContain('linear time');
  });
});

describe('changing delivery never changes the technical grade', () => {
  const TRANSCRIPT =
    'I would use a slow and fast pointer, which is linear time and constant space.';

  const deliveryVariants: Array<[string, Delivery]> = [
    [
      'calm and fluent',
      {
        wordsPerMinute: 140,
        fillerCount: 0,
        pauseCount: 2,
        speakingTimeMs: 60000,
        wordStartMs: 0,
        confidence: 0.98,
      },
    ],
    [
      'very fast with many fillers',
      {
        wordsPerMinute: 260,
        fillerCount: 30,
        pauseCount: 0,
        speakingTimeMs: 20000,
        wordStartMs: 10,
        confidence: 0.6,
      },
    ],
    [
      'very slow with long pauses',
      {
        wordsPerMinute: 60,
        fillerCount: 12,
        pauseCount: 25,
        speakingTimeMs: 170000,
        wordStartMs: 4000,
        confidence: 0.3,
      },
    ],
    ['sentinel values', SENTINEL_DELIVERY],
  ];

  it('gives the same grade and sends the same input for the same transcript', async () => {
    const runs = await Promise.all(
      deliveryVariants.map(async ([, d]) => {
        const s = setup(answerRow(TRANSCRIPT, d));
        await s.service.gradeAnswer('a1');
        return { input: s.grader.inputs[0], grade: savedGrade(s.create) };
      }),
    );
    for (const run of runs.slice(1)) {
      expect(run.input).toEqual(runs[0].input);
      expect(run.grade).toEqual(runs[0].grade);
    }
  });

  it('adding filler words to the transcript does not change the grade either', async () => {
    const clean = setup(answerRow(TRANSCRIPT, deliveryVariants[0][1]));
    const withFillers = setup(
      answerRow(`um ${TRANSCRIPT.replace('which', 'uh which')} hmm`, deliveryVariants[1][1]),
    );
    await clean.service.gradeAnswer('a1');
    await withFillers.service.gradeAnswer('a1');
    expect(savedGrade(withFillers.create)).toEqual(savedGrade(clean.create));
  });
});
