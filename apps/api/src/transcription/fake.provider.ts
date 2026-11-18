import type { TranscriptionProvider, TranscriptionResult } from './transcription.types.js';

/** A fixed transcript for local development and CI, so the whole flow runs without API keys. */
export class FakeTranscriptionProvider implements TranscriptionProvider {
  async transcribe(): Promise<TranscriptionResult> {
    const text =
      'um so I would use a slow and fast pointer the slow pointer moves one step and uh the fast pointer moves two steps ' +
      'if fast reaches null there is no cycle and if the pointers meet there is a cycle this is O(n) time and O(1) extra space';
    let t = 0;
    const words = text.split(' ').map((w, i) => {
      const gap = i === 12 ? 1200 : 120; // one noticeable pause
      const word = { text: w, start: t + gap, end: t + gap + 280, confidence: 0.95 };
      t = word.end;
      return word;
    });
    return { providerJobId: 'fake', text, words, confidence: 0.95, durationMs: t };
  }

  async deleteJob(): Promise<void> {
    // nothing is hosted anywhere
  }
}
