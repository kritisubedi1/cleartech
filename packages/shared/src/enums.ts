/** The four technical tracks defined in the proposal. Keep in sync with prisma `Track`. */
export const TRACKS = ['DSA', 'COMPLEXITY', 'OOD', 'SYSTEMS'] as const;
export type Track = (typeof TRACKS)[number];

export const TRACK_LABELS: Record<Track, string> = {
  DSA: 'Data Structures & Algorithms',
  COMPLEXITY: 'Complexity Analysis',
  OOD: 'Object-Oriented Design',
  SYSTEMS: 'Systems Basics',
};

/** Lifecycle of a single recorded answer through the two pipelines. */
export const ANSWER_STATUSES = [
  'UPLOADED',
  'TRANSCRIBING',
  'TRANSCRIBED',
  'SCORING',
  'COMPLETE',
  'FAILED',
] as const;
export type AnswerStatus = (typeof ANSWER_STATUSES)[number];
