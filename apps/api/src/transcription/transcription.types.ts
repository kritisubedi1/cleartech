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
  transcribe(input: TranscriptionInput): Promise<TranscriptionResult>;
  /** Deletes the provider's hosted copy of a job (transcript and uploaded audio). Already gone counts as done. */
  deleteJob?(jobId: string): Promise<void>;
}

export interface TranscriptionInput {
  filePath: string | null;
  keyTerms: string[];
  jobId?: string | null;
  /** Persist before polling; null clears a terminal/deleted provider job. */
  onJob?: (id: string | null, model: string) => Promise<void>;
}

export const TRANSCRIPTION_PROVIDER = Symbol('TRANSCRIPTION_PROVIDER');
