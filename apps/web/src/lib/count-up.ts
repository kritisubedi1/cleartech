/**
 * The number to show `elapsed` ms into a count-up to `target`. It eases out and moves in half
 * points, the same steps graders use, and always ends on the exact score.
 */
export function countUpValue(target: number, elapsed: number, duration: number): number {
  if (elapsed <= 0) return 0;
  if (elapsed >= duration) return target;
  const t = elapsed / duration;
  const eased = 1 - (1 - t) ** 3;
  return Math.min(target, Math.floor(target * eased * 2) / 2);
}
