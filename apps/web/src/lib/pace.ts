/** How this answer's pace compares with the typical range, in words. */
export function paceVerdict(wpm: number, min: number, max: number): string {
  if (wpm < min) return 'slower than typical';
  if (wpm > max) return 'faster than typical';
  return 'within the typical range';
}

/** Where a pace sits on a 0 to `scale` bar, as a CSS percentage. Off-scale values stay on the bar. */
export function barPosition(wpm: number, scale = 250): string {
  return `${(Math.min(Math.max(wpm, 0), scale) / scale) * 100}%`;
}
