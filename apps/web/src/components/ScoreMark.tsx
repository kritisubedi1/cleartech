import { useEffect, useState } from 'react';
import { countUpValue } from '../lib/count-up.ts';

// the marker circle is drawn from 0.25s to 0.95s (see .score-mark path), so the number climbs with it
const DELAY_MS = 250;
const DURATION_MS = 700;

/**
 * The technical score, circled once in blue marker like a mark on a whiteboard.
 * The circle is not a progress meter: it is drawn the same way for any score.
 */
export function ScoreMark({ score, max }: { score: number; max: number }) {
  const shown = useCountUp(score);
  return (
    <p className="score-mark" role="img" aria-label={`Score ${score} out of ${max}`}>
      <span aria-hidden="true">
        {shown} <small>/ {max}</small>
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

/** Counts from 0 to the score once, unless the student prefers less motion. */
function useCountUp(target: number): number {
  const still =
    typeof window === 'undefined' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [value, setValue] = useState(still ? target : 0);

  useEffect(() => {
    if (still) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setValue(countUpValue(target, now - start - DELAY_MS, DURATION_MS));
      if (now - start < DELAY_MS + DURATION_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, still]);

  return still ? target : value;
}
