// The AI interviewer's voice, using the browser's own speech (free, nothing is sent to us).
// If the browser can't speak, or the student mutes it, we still wait about as long as the line
// would take to say, so the call keeps the same rhythm and the captions stay readable.

/** Turns written maths into words, so "O(m + n)" is read as "O of m plus n". */
export function speakable(text: string): string {
  return text
    .replace(/O\(([^)]*)\)/g, (_m, inner: string) => `O of ${inner}`)
    .replace(/<=/g, ' less than or equal to ')
    .replace(/>=/g, ' greater than or equal to ')
    .replace(/\s\+\s/g, ' plus ')
    .replace(/\^2\b/g, ' squared')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Roughly how long a line takes to say, in ms (about 160 words a minute, plus a breath). */
export function speakingTime(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.round((words / 160) * 60_000) + 600;
}

// voices that sound most like a person, best first. names differ by browser and system
const NATURAL = [
  /natural/i,
  /neural/i,
  /premium/i,
  /enhanced/i,
  /google us english/i,
  /samantha/i,
  /\bava\b/i,
  /aria/i,
  /jenny/i,
  /allison/i,
];

/** The voice to use: the first match for the interviewer's own list, then the most natural one. */
export function pickVoice(
  voices: SpeechSynthesisVoice[],
  prefer: RegExp[] = [],
): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => /^en[-_](US|CA|GB|AU|IE)/i.test(v.lang));
  for (const pattern of [...prefer, ...NATURAL]) {
    const v = english.find((x) => pattern.test(x.name));
    if (v) return v;
  }
  return english[0] ?? voices.find((v) => v.lang.startsWith('en')) ?? null;
}

const synth = (): SpeechSynthesis | null =>
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

/** Chrome loads its voices a moment after the page, so ask early to have them ready. */
export function warmUpVoices(): void {
  synth()?.getVoices();
}

/**
 * Says a line and calls onEnd once, when it's finished (or skipped). Returns a function that stops it.
 * Long lines are split into sentences, because Chrome cuts off long utterances.
 */
export function speak(
  text: string,
  { muted, onEnd, voices = [] }: { muted: boolean; onEnd: () => void; voices?: RegExp[] },
) {
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(safety);
    onEnd();
  };
  const s = synth();
  const said = speakable(text);
  // a safety net: some browsers never fire "end", and the call must not get stuck
  const safety = window.setTimeout(done, speakingTime(said) * (s && !muted ? 1.6 : 1) + 1500);

  if (s && !muted) {
    s.cancel();
    const voice = pickVoice(s.getVoices(), voices);
    const parts = said.match(/[^.!?]+[.!?]*/g) ?? [said];
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part.trim());
      if (voice) u.voice = voice;
      u.rate = 1;
      u.pitch = 1;
      if (i === parts.length - 1) {
        u.onend = done;
        u.onerror = done;
      }
      s.speak(u);
    });
  }

  return () => {
    finished = true;
    window.clearTimeout(safety);
    synth()?.cancel();
  };
}
