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

export function answerFailureMessage(code: string | null): string {
  switch (code) {
    case 'TRANSCRIPTION_TIMEOUT':
      return 'Transcription took too long. Ask the facilitator to retry this answer.';
    case 'TRANSCRIPTION_UNAVAILABLE':
      return 'The transcription service is temporarily unavailable. Ask the facilitator to retry.';
    case 'TRANSCRIPTION_CONFIGURATION':
      return 'Transcription is unavailable due to a service configuration problem. Please contact the facilitator.';
    case 'TRANSCRIPTION_REJECTED':
    case 'TRANSCRIPTION_INVALID_RESULT':
      return 'We could not transcribe this recording reliably. Please contact the facilitator or record again.';
    case 'AUDIO_UNAVAILABLE':
      return 'The recording is no longer available. Please record your answer again.';
    case 'SCORING_FAILED':
      return 'Your transcript was saved, but feedback could not be completed. Ask the facilitator to retry.';
    case 'PROCESS_INTERRUPTED':
      return 'Processing was interrupted. Ask the facilitator to retry this answer.';
    default:
      return 'We could not process this recording. Please contact the facilitator or record again.';
  }
}
