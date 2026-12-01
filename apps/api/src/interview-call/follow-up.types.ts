/**
 * Practice "interview call": after an answer is graded, the AI interviewer asks one follow-up
 * question and reacts to the reply. This is only for practice. Nothing here is stored or graded,
 * and nothing here may change a grade, so this folder never writes to the database.
 */

import type { InterviewerStyle, Track } from '@cleartech/shared';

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

/** Resume interview input. Never saved. */
export interface ResumeInput {
  style: InterviewerStyle;
  /** topic, if there is one */
  track?: Track;
  /** already cleaned */
  resume: string;
}

/** A question and the resume words it's about (so we can check it). */
export interface ResumeQuestion {
  question: string;
  anchor: string;
}

/** Conversation on one resume item. The last turn is the newest reply. */
export interface ResumeChatInput {
  style: InterviewerStyle;
  resume: string;
  turns: { question: string; reply: string }[];
  /** false once the follow-ups are used up */
  canFollowUp: boolean;
}

export interface ResumeChatResult {
  reaction: string;
  /** next question, or null to move on */
  followUp: string | null;
}

/** Feedback at the end. Not a score. */
export interface ResumeFeedbackInput {
  style: InterviewerStyle;
  resume: string;
  items: { turns: { question: string; reply: string }[] }[];
}

export interface ResumeFeedbackResult {
  /** one per question */
  items: { strength: string; improve: string }[];
  overall: string;
}

export interface FollowUpCoach {
  /** one short spoken follow-up question */
  ask(input: FollowUpInput): Promise<string>;
  /** opening questions about the resume */
  askAboutResume(input: ResumeInput): Promise<ResumeQuestion[]>;
  /** reaction to a reply, and maybe a follow-up */
  converse(input: ResumeChatInput): Promise<ResumeChatResult>;
  /** what went well and what to add, per question */
  resumeFeedback(input: ResumeFeedbackInput): Promise<ResumeFeedbackResult>;
  /** one or two short spoken sentences reacting to the reply */
  react(input: ReactionInput): Promise<string>;
}

export const FOLLOW_UP_COACH = Symbol('FOLLOW_UP_COACH');
