// Research export for CT-32. Only participant codes, no names or emails.
// Transcripts, notes and comments are left out because someone might write a name in them.
import type { PrismaService } from '../prisma/prisma.service.js';

type Row = Record<string, string | number | null>;

const answerInclude = {
  session: { include: { user: { select: { participantCode: true } } } },
  question: { select: { slug: true, track: true } },
  rubric: { select: { version: true, maxScore: true } },
  contentGrade: { include: { scores: { include: { criterion: true } } } },
  humanGrades: {
    include: { scores: { include: { criterion: true } } },
    orderBy: { createdAt: 'asc' as const },
  },
  deliveryMetrics: true,
  termAudit: true,
};

function completeAnswers(prisma: PrismaService) {
  return prisma.answer.findMany({
    where: { status: 'COMPLETE' },
    include: answerInclude,
    orderBy: { createdAt: 'asc' },
  });
}

type Answers = Awaited<ReturnType<typeof completeAnswers>>;

// show graders as grader_1, grader_2 instead of their user ids
function graderLabels(answers: Answers): Map<string, string> {
  const first = new Map<string, number>();
  for (const a of answers)
    for (const h of a.humanGrades) {
      const t = h.createdAt.getTime();
      if (!first.has(h.graderId) || t < first.get(h.graderId)!) first.set(h.graderId, t);
    }
  const ids = [...first.keys()].sort((x, y) => first.get(x)! - first.get(y)!);
  return new Map(ids.map((id, i) => [id, `grader_${i + 1}`]));
}

// one row per answer, criterion and rater (ai or grader_n). agreement.py reads this
export async function criterionScoreRows(prisma: PrismaService): Promise<Row[]> {
  const answers = await completeAnswers(prisma);
  const label = graderLabels(answers);
  return answers.flatMap((a) => {
    const base = {
      answer_id: a.id,
      participant: a.session.user.participantCode,
      question_slug: a.question.slug,
      track: a.question.track,
      rubric_version: a.rubric.version,
    };
    const ai = (a.contentGrade?.scores ?? []).map((s) => ({
      ...base,
      criterion_key: s.criterion.key,
      max_points: s.criterion.points,
      rater: 'ai',
      points: s.pointsAwarded,
    }));
    const humans = a.humanGrades.flatMap((h) =>
      h.scores.map((s) => ({
        ...base,
        criterion_key: s.criterion.key,
        max_points: s.criterion.points,
        rater: label.get(h.graderId)!,
        points: s.pointsAwarded,
      })),
    );
    return [...ai, ...humans];
  });
}

// one row per answer with the totals, delivery metrics and term check
export async function answerRows(prisma: PrismaService): Promise<Row[]> {
  const answers = await completeAnswers(prisma);
  const label = graderLabels(answers);
  return answers.map((a) => {
    const d = a.deliveryMetrics;
    const t = a.termAudit;
    const [h1, h2] = a.humanGrades;
    return {
      answer_id: a.id,
      participant: a.session.user.participantCode,
      question_slug: a.question.slug,
      track: a.question.track,
      rubric_version: a.rubric.version,
      max_score: a.rubric.maxScore,
      ai_model: a.contentGrade?.model ?? null,
      prompt_version: a.contentGrade?.promptVersion ?? null,
      ai_total: a.contentGrade?.totalScore ?? null,
      human_grades: a.humanGrades.length,
      human_1: h1 ? label.get(h1.graderId)! : null,
      human_1_total: h1?.totalScore ?? null,
      human_2: h2 ? label.get(h2.graderId)! : null,
      human_2_total: h2?.totalScore ?? null,
      delivery_rules_version: d?.rulesVersion ?? null,
      wpm: d?.wordsPerMinute ?? null,
      filler_count: d?.fillerCount ?? null,
      filler_per_min: d?.fillerPerMinute ?? null,
      pause_count: d?.pauseCount ?? null,
      long_pause_count: d?.longPauseCount ?? null,
      mean_pause_ms: d?.meanPauseMs ?? null,
      speaking_time_ms: d?.speakingTimeMs ?? null,
      terms_checked: t ? 'yes' : 'no',
      terms_expected: t ? t.expectedTerms.length : null,
      terms_missed: t ? t.missedTerms.length : null,
      missed_terms: t ? t.missedTerms.join('; ') : null,
    };
  });
}

/** One row per answer that has delivery metrics (pace, fillers, pauses). */
export async function deliveryRows(prisma: PrismaService): Promise<Row[]> {
  const rows = await prisma.deliveryMetrics.findMany({
    include: { answer: { include: { question: { select: { slug: true, track: true } } } } },
  });
  return rows.map((d) => ({
    answer_id: d.answerId,
    question_slug: d.answer.question.slug,
    track: d.answer.question.track,
    rules_version: d.rulesVersion,
    wpm: d.wordsPerMinute,
    filler_count: d.fillerCount,
    filler_per_min: d.fillerPerMinute,
    pause_count: d.pauseCount,
    long_pause_count: d.longPauseCount,
    mean_pause_ms: d.meanPauseMs,
    speaking_time_ms: d.speakingTimeMs,
  }));
}

const EMAIL = /[^\s,"@]+@[^\s,"@]+\.[a-z]{2,}/i;
const AUDIO_FILE = /\.(webm|ogg|m4a|mp4|wav|mp3)\b/i;
const BANNED_COLUMNS =
  /^(email|email_hash|name|first_name|last_name|mun_id|transcript|notes|comment|audio_path)$/i;

// returns what's wrong with the csv, or an empty list if it's ok to share
export function findPersonalData(csv: string): string[] {
  const problems: string[] = [];
  const [header = '', ...lines] = csv.split('\n');
  for (const col of header.split(',')) {
    if (BANNED_COLUMNS.test(col.trim())) problems.push(`column "${col}" is not allowed`);
  }
  lines.forEach((line, i) => {
    if (EMAIL.test(line)) problems.push(`row ${i + 1} looks like it has an email`);
    if (AUDIO_FILE.test(line)) problems.push(`row ${i + 1} looks like it has an audio file name`);
  });
  return problems;
}
