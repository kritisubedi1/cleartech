export type TranscriptionErrorCode =
  | 'TRANSCRIPTION_TIMEOUT'
  | 'TRANSCRIPTION_UNAVAILABLE'
  | 'TRANSCRIPTION_CONFIGURATION'
  | 'TRANSCRIPTION_REJECTED'
  | 'TRANSCRIPTION_INVALID_RESULT'
  | 'AUDIO_UNAVAILABLE';

export class TranscriptionError extends Error {
  constructor(
    readonly code: TranscriptionErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Temporary failures where running the same answer again is safe: the recording or
 * transcript is still saved and nothing about the answer changes. Students can retry
 * these themselves; anything else needs a new recording or the facilitator.
 */
export const STUDENT_RETRYABLE_FAILURES: ReadonlySet<string> = new Set([
  'TRANSCRIPTION_TIMEOUT',
  'TRANSCRIPTION_UNAVAILABLE',
  'SCORING_FAILED',
  'PROCESS_INTERRUPTED',
]);

export function answerFailureMessage(code: string | null): string {
  switch (code) {
    case 'TRANSCRIPTION_TIMEOUT':
      return 'Transcription took too long. Your recording is saved, so press Try again.';
    case 'TRANSCRIPTION_UNAVAILABLE':
      return 'The transcription service is busy right now. Your recording is saved, so press Try again in a minute.';
    case 'TRANSCRIPTION_CONFIGURATION':
      return 'Transcription is unavailable due to a service configuration problem. Please contact the facilitator.';
    case 'TRANSCRIPTION_REJECTED':
    case 'TRANSCRIPTION_INVALID_RESULT':
      return 'We could not transcribe this recording reliably. Please contact the facilitator or record again.';
    case 'AUDIO_UNAVAILABLE':
      return 'The recording is no longer available. Please record your answer again.';
    case 'SCORING_FAILED':
      return 'Your answer was saved, but the feedback did not finish. Press Try again.';
    case 'PROCESS_INTERRUPTED':
      return 'Processing was interrupted. Your recording is saved, so press Try again.';
    default:
      return 'We could not process this recording. Please contact the facilitator or record again.';
  }
}
