// Resume interview helpers. The web app and the API both use the cleaner,
// so personal details are gone before the text leaves the student's computer.

/** Max resume text we send. A 1-2 page resume fits. */
export const RESUME_MAX_CHARS = 8000;
/** Resume questions per interview. */
export const RESUME_QUESTION_COUNT = 3;
/** Follow-ups allowed on one resume item. */
export const RESUME_MAX_FOLLOW_UPS = 2;

/** Lowercase, single spaces, plain quotes. Used to check a phrase is really in the resume. */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin|github)\.com\/\S*/gi;
// phone numbers like (709) 555-0123 or +1 709 555 0123
const PHONE = /\+?\d[\d\s().-]{8,}\d/g;
const STUDENT_NUMBER = /\b20\d{7}\b/g;
// a top line like "Jane Q. Doe" (2 to 4 capitalised words)
const NAME_LINE = /^\s*[A-Z][\p{L}'’-]*\.?(?:\s+[A-Z][\p{L}'’-]*\.?){1,3}\s*$/u;

/** First name from the top of the resume ("Sam Q. Rivera" -> "Sam"). Only used in the browser. */
export function resumeFirstName(raw: string): string | null {
  const first = raw
    .replace(/\r/g, '')
    .split('\n')
    .find((l) => l.trim());
  if (!first || !NAME_LINE.test(first)) return null;
  const word = first.trim().split(/\s+/)[0].replace(/\.$/, '');
  // a heading like "Resume" or "CV" isn't a name
  return /^(r[eé]sum[eé]|curriculum|cv)$/i.test(word) ? null : word;
}

/** Removes the name line and contact details, tidies spaces and cuts it to the max length. */
export function cleanResumeText(raw: string): string {
  const lines = raw.replace(/\r/g, '').split('\n');
  const firstText = lines.findIndex((l) => l.trim());
  if (firstText !== -1 && NAME_LINE.test(lines[firstText])) lines[firstText] = '[name]';
  return lines
    .join('\n')
    .replace(EMAIL, '[email]')
    .replace(LINK, '[link]')
    .replace(STUDENT_NUMBER, '[number]')
    .replace(PHONE, '[phone]')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, RESUME_MAX_CHARS);
}

// Phrases that can sound unsure. Only counted, never scored.
const HEDGES = [
  "i'm not sure",
  'i am not sure',
  "i don't know",
  'i think',
  'i guess',
  'i believe',
  'maybe',
  'probably',
  'kind of',
  'sort of',
  'i feel like',
];

/** Unsure phrases in a transcript, in order. */
export function findHedges(transcript: string): string[] {
  const text = ` ${normalizeForMatch(transcript)
    .replace(/[^a-z' ]/g, ' ')
    .replace(/\s+/g, ' ')} `;
  const found: { at: number; phrase: string }[] = [];
  const taken = new Set<number>();
  for (const phrase of HEDGES) {
    let at = text.indexOf(` ${phrase} `);
    while (at !== -1) {
      if (![...Array(phrase.length).keys()].some((k) => taken.has(at + 1 + k))) {
        found.push({ at, phrase });
        for (let k = 0; k < phrase.length; k++) taken.add(at + 1 + k);
      }
      at = text.indexOf(` ${phrase} `, at + 1);
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.phrase);
}
