/**
 * Finds each criterion's evidence quote inside the full transcript, so the report can
 * highlight the words that earned points. The grader sees the transcript with fillers
 * removed, so fillers between words are allowed when matching.
 */
const FILLERS = 'um|umm|uh|uhh|uhm|er|erm|ah|hmm|mm|mhm';

export interface EvidenceQuote {
  key: string;
  quote: string | null;
}

export interface TranscriptPart {
  text: string;
  key: string | null;
}

function quotePattern(quote: string): RegExp | null {
  const words = quote.toLowerCase().match(/[a-z0-9]+/g);
  if (!words || words.length === 0) return null;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const gap = `[^a-z0-9]+(?:(?:${FILLERS})[^a-z0-9]+)*`;
  return new RegExp(`\\b${escaped.join(gap)}\\b`, 'i');
}

/** Splits the transcript into plain and highlighted parts. Quotes that are not found are skipped. */
export function splitByEvidence(transcript: string, quotes: EvidenceQuote[]): TranscriptPart[] {
  const found: { start: number; end: number; key: string }[] = [];
  for (const { key, quote } of quotes) {
    if (!quote) continue;
    const re = quotePattern(quote);
    const m = re ? re.exec(transcript) : null;
    if (!m) continue;
    const start = m.index;
    const end = start + m[0].length;
    if (found.some((f) => start < f.end && end > f.start)) continue; // keep the first of any overlap
    found.push({ start, end, key });
  }
  found.sort((a, b) => a.start - b.start);

  const parts: TranscriptPart[] = [];
  let at = 0;
  for (const f of found) {
    if (f.start > at) parts.push({ text: transcript.slice(at, f.start), key: null });
    parts.push({ text: transcript.slice(f.start, f.end), key: f.key });
    at = f.end;
  }
  if (at < transcript.length) parts.push({ text: transcript.slice(at), key: null });
  return parts;
}
