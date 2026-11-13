/**
 * The technical score, circled once in blue marker like a mark on a whiteboard.
 * The circle is not a progress meter: it is drawn the same way for any score.
 */
export function ScoreMark({ score, max }: { score: number; max: number }) {
  return (
    <p className="score-mark" aria-label={`Score ${score} out of ${max}`}>
      <span aria-hidden="true">
        {score} <small>/ {max}</small>
      </span>
      <svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">
        <path
          pathLength={1}
          d="M118 14 C 96 4, 40 6, 18 26 C 2 41, 10 70, 50 80 C 92 89, 146 78, 152 50 C 157 28, 128 9, 84 10"
        />
      </svg>
    </p>
  );
}
