import type { InterviewerStyle } from '@cleartech/shared';

// The AI interviewers a student can pick. They only differ in name, voice and look; the
// questions, the grading and the follow-up rules are the same for all of them.

/** How an interviewer is drawn (components/InterviewerFace.tsx). Made-up people, not real ones. */
export interface InterviewerLook {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long' | 'curly';
  shirt: string;
  glasses?: boolean;
}

export interface Interviewer {
  id: string;
  name: string;
  look: InterviewerLook;
  /** voice names to look for in the browser, best first. Browsers name their voices differently */
  voices: RegExp[];
}

export const INTERVIEWERS: Interviewer[] = [
  {
    id: 'alex',
    name: 'Alex',
    look: { skin: '#E3B18C', hair: '#3B2A20', hairStyle: 'short', shirt: '#2F3E5C' },
    voices: [/google us english/i, /natural/i, /neural/i, /premium/i, /enhanced/i],
  },
  {
    id: 'maya',
    name: 'Maya',
    look: { skin: '#A86B48', hair: '#1E1513', hairStyle: 'long', shirt: '#7A3E5D' },
    voices: [/samantha/i, /\bava\b/i, /allison/i, /aria/i, /jenny/i, /zira/i, /female/i],
  },
  {
    id: 'sam',
    name: 'Sam',
    look: { skin: '#F2D3B8', hair: '#8A4B2A', hairStyle: 'curly', shirt: '#2F6B5B', glasses: true },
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
