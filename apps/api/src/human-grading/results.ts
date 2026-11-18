// Quick agreement view for the Results page. The formal numbers for the report come from
// analysis/agreement.py; this is a live check while grading is going on.
import { TRACKS, type ResultsSummary, type Track } from '@cleartech/shared';

export interface ResultsInput {
  answerId: string;
  participantCode: string;
  track: Track;
  questionSlug: string;
  maxScore: number;
  /** null when the AI grade is missing */
  ai: { total: number; criteria: Record<string, number> } | null;
  /** in the order the graders marked it */
  humans: { total: number; criteria: Record<string, number> }[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
const round3 = (x: number | null) => (x === null ? null : Math.round(x * 1000) / 1000);

export function summarizeResults(answers: ResultsInput[]): ResultsSummary {
  const aiGraded = answers.filter((a) => a.ai);
  // blind grading: an answer is shown only once two people have marked it
  const ready = aiGraded.filter((a) => a.humans.length >= 2);

  const points = ready.map((a) => {
    const [h1, h2] = a.humans;
    const humanAvg = (h1!.total + h2!.total) / 2;
    return {
      answerId: a.answerId,
      participantCode: a.participantCode,
      track: a.track,
      questionSlug: a.questionSlug,
      maxScore: a.maxScore,
      aiTotal: a.ai!.total,
      humanTotals: [h1!.total, h2!.total],
      aiPct: (a.ai!.total / a.maxScore) * 100,
      humanPct: (humanAvg / a.maxScore) * 100,
    };
  });

  let aiPairs = 0;
  let aiSame = 0;
  let hhPairs = 0;
  let hhSame = 0;
  for (const a of ready) {
    const [h1, h2] = a.humans;
    for (const [key, aiPts] of Object.entries(a.ai!.criteria)) {
      for (const h of [h1!, h2!]) {
        if (!(key in h.criteria)) continue;
        aiPairs++;
        if (h.criteria[key] === aiPts) aiSame++;
      }
    }
    for (const [key, p1] of Object.entries(h1!.criteria)) {
      if (!(key in h2!.criteria)) continue;
      hhPairs++;
      if (h2!.criteria[key] === p1) hhSame++;
    }
  }

  const absDiffs = points.map((p) => Math.abs(p.aiPct - p.humanPct));
  return {
    counts: {
      completeAnswers: answers.length,
      aiGraded: aiGraded.length,
      oneHumanGrade: aiGraded.filter((a) => a.humans.length === 1).length,
      fullyGraded: ready.length,
    },
    meanAbsDiffPct: round1(mean(absDiffs)),
    meanBiasPct: round1(mean(points.map((p) => p.aiPct - p.humanPct))),
    aiHumanExact: aiPairs ? round3(aiSame / aiPairs) : null,
    humanHumanExact: hhPairs ? round3(hhSame / hhPairs) : null,
    byTrack: TRACKS.map((track) => {
      const mine = points.filter((p) => p.track === track);
      return {
        track,
        n: mine.length,
        meanAbsDiffPct: round1(mean(mine.map((p) => Math.abs(p.aiPct - p.humanPct)))),
      };
    }),
    points: points.map((p) => ({ ...p, aiPct: round1(p.aiPct)!, humanPct: round1(p.humanPct)! })),
  };
}
