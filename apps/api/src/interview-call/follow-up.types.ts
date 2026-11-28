/**
 * Practice "interview call": after an answer is graded, the AI interviewer asks one follow-up
 * question and reacts to the reply. This is only for practice. Nothing here is stored or graded,
 * and nothing here may change a grade, so this folder never writes to the database.
 */

import type { InterviewerStyle } from '@cleartech/shared';

export interface FollowUpInput {
  style: InterviewerStyle;
  questionPrompt: string;
  transcript: string;
  /** rubric points the student didn't get full marks for, in plain words */
  missedPoints: string[];
}

export interface ReactionInput {
  style: InterviewerStyle;
  questionPrompt: string;
  followUp: string;
  reply: string;
}

export interface FollowUpCoach {
  /** one short spoken follow-up question */
  ask(input: FollowUpInput): Promise<string>;
  /** one or two short spoken sentences reacting to the reply */
  react(input: ReactionInput): Promise<string>;
}

export const FOLLOW_UP_COACH = Symbol('FOLLOW_UP_COACH');
