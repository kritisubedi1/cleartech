import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickVoice, speak, speakable, speakingTime } from './speech.ts';

// a stand-in for the browser's speech engine, so the timing rules can be checked exactly
class FakeUtterance {
  voice: unknown = null;
  lang = '';
  rate = 1;
  pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}

function fakeSynth() {
  const queue: FakeUtterance[] = [];
  const synth = {
    speaking: false,
    pending: false,
    queue,
    cancelled: 0,
    getVoices: () => [],
    speak: (u: FakeUtterance) => {
      queue.push(u);
      synth.pending = true;
    },
    cancel: () => {
      synth.cancelled++;
      queue.length = 0;
      synth.speaking = false;
      synth.pending = false;
    },
    resume: () => undefined,
  };
  return synth;
}

let synth: ReturnType<typeof fakeSynth>;

beforeEach(() => {
  vi.useFakeTimers();
  synth = fakeSynth();
  vi.stubGlobal('window', { ...globalThis, speechSynthesis: synth, setTimeout, clearTimeout });
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('speakable', () => {
  it('reads maths as words', () => {
    expect(speakable('It runs in O(n log n), and n^2 <= m + k.')).toBe(
      'It runs in O of n log n, and n squared less than or equal to m plus k.',
    );
  });
});

describe('saying "resume"', () => {
  it('is read as the noun, not the verb', () => {
    expect(speakable("I've read your resume. Two Resumes.")).toBe(
      "I've read your résumé. Two résumés.",
    );
  });
});

describe('speakingTime', () => {
  it('is about 160 words a minute plus a breath', () => {
    expect(speakingTime('one two three four five six seven eight')).toBe(3600);
  });
});

describe('pickVoice', () => {
  const v = (name: string, lang = 'en-US') => ({ name, lang }) as SpeechSynthesisVoice;
  it("prefers the interviewer's own voice, then a natural one, then any English voice", () => {
    const voices = [v('Fred'), v('Samantha'), v('Daniel', 'en-GB'), v('Thomas', 'fr-FR')];
    expect(pickVoice(voices, [/daniel/i])?.name).toBe('Daniel');
    expect(pickVoice(voices)?.name).toBe('Samantha');
    expect(pickVoice([v('Fred'), v('Thomas', 'fr-FR')])?.name).toBe('Fred');
    expect(pickVoice([v('Thomas', 'fr-FR')])).toBeNull();
  });
});

describe('speak', () => {
  it('says a long line sentence by sentence and finishes once', () => {
    const onEnd = vi.fn();
    speak('First question. How does a heap work? Take your time.', { muted: false, onEnd });
    expect(synth.queue.map((u) => u.text)).toEqual([
      'First question.',
      'How does a heap work?',
      'Take your time.',
    ]);
    synth.queue.forEach((u) => u.onstart?.());
    synth.queue[2].onend?.();
    synth.queue[2].onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('never cuts off a slow voice: each sentence that starts pushes the safety timer back', () => {
    const onEnd = vi.fn();
    const line = 'One two three. Four five six. Seven eight nine.';
    speak(line, { muted: false, onEnd });
    const [a, b, c] = synth.queue;
    // each sentence takes about 5 seconds: much slower than the estimate for the whole line
    a.onstart?.();
    vi.advanceTimersByTime(5000);
    b.onstart?.();
    vi.advanceTimersByTime(5000);
    c.onstart?.();
    vi.advanceTimersByTime(5000);
    expect(15_000).toBeGreaterThan(speakingTime(line) * 1.6 + 1500);
    // far past the first estimate, but the voice is still going, so the line isn't ended early
    expect(onEnd).not.toHaveBeenCalled();
    c.onend?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('still moves on if the browser never says it finished', () => {
    const onEnd = vi.fn();
    speak('Hello there.', { muted: false, onEnd });
    synth.queue[0].onstart?.();
    vi.advanceTimersByTime(60_000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('resets a frozen voice once and tries again with the default voice', () => {
    const onEnd = vi.fn();
    speak('Hello there.', { muted: false, onEnd });
    expect(synth.queue).toHaveLength(1);
    // nothing started within two seconds: Chrome's voice is stuck
    vi.advanceTimersByTime(2000);
    expect(synth.cancelled).toBe(1);
    expect(synth.queue).toHaveLength(1);
    expect(synth.queue[0].voice).toBeNull();
    // only one retry
    vi.advanceTimersByTime(2000);
    expect(synth.cancelled).toBe(2);
    expect(synth.queue).toHaveLength(0);
  });

  it("an interruption from our own cancel doesn't end the line, a real error does", () => {
    const onEnd = vi.fn();
    speak('Hello there.', { muted: false, onEnd });
    const u = synth.queue[0];
    u.onerror?.({ error: 'interrupted' });
    expect(onEnd).not.toHaveBeenCalled();
    u.onerror?.({ error: 'synthesis-failed' });
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('when muted, says nothing but keeps the rhythm of the call', () => {
    const onEnd = vi.fn();
    speak('One two three four five six seven eight.', { muted: true, onEnd });
    expect(synth.queue).toHaveLength(0);
    vi.advanceTimersByTime(3600 + 1499);
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('stopping clears the line without ending it, and only cancels if something is playing', () => {
    const onEnd = vi.fn();
    const stop = speak('Hello there.', { muted: false, onEnd });
    synth.pending = false;
    stop();
    expect(synth.cancelled).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(onEnd).not.toHaveBeenCalled();
  });
});
