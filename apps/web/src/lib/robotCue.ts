/** Things a page can ask the robot to do: look somewhere, shake its head, nod, or go back to following the pointer. */
export type RobotCue =
  | { type: 'look'; x: number; y: number }
  | { type: 'shake' }
  | { type: 'nod' }
  | { type: 'reset' };

export const ROBOT_CUE_EVENT = 'cleartech:robot';

export function robotCue(cue: RobotCue) {
  window.dispatchEvent(new CustomEvent<RobotCue>(ROBOT_CUE_EVENT, { detail: cue }));
}
