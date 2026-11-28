import type { InterviewerStyle } from '@cleartech/shared';

// The AI interviewers a student can pick. They only differ in name and voice; the questions,
// the grading and the follow-up rules are the same for all of them.
export interface Interviewer {
  id: string;
  name: string;
  /** voice names to look for in the browser, best first. Browsers name their voices differently */
  voices: RegExp[];
}

export const INTERVIEWERS: Interviewer[] = [
  {
    id: 'alex',
    name: 'Alex',
    voices: [/google us english/i, /natural/i, /neural/i, /premium/i, /enhanced/i],
  },
  {
    id: 'maya',
    name: 'Maya',
    voices: [/samantha/i, /\bava\b/i, /allison/i, /aria/i, /jenny/i, /zira/i, /female/i],
  },
  {
    id: 'sam',
    name: 'Sam',
    // \bmale\b doesn't match "female"
    voices: [
      /daniel/i,
      /\bguy\b/i,
      /\bdavid\b/i,
      /google uk english male/i,
      /\bmale\b/i,
      /\bfred\b/i,
    ],
  },
];

export const STYLE_LABELS: Record<InterviewerStyle, { label: string; hint: string }> = {
  friendly: { label: 'Friendly', hint: 'Warm and encouraging' },
  neutral: { label: 'Neutral', hint: 'Polite and to the point' },
  tough: { label: 'Tough', hint: 'Direct, like a strict senior interviewer' },
};
