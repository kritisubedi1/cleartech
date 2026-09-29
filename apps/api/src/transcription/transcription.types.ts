/** Word-level timestamp, in milliseconds from the start of the recording. */
export interface TimedWord {
  text: string;
  start: number;
  end: number;
  confidence?: number;
}

export interface TranscriptionResult {
  providerJobId: string | null;
  text: string;
  words: TimedWord[];
  confidence: number | null;
  durationMs: number | null;
}

export interface TranscriptionProvider {
  transcribe(input: { filePath: string; keyTerms: string[] }): Promise<TranscriptionResult>;
}

export const TRANSCRIPTION_PROVIDER = Symbol('TRANSCRIPTION_PROVIDER');
