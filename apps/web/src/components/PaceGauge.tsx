import { barPosition, paceVerdict } from '../lib/pace.ts';

// A bar from 0 to 250 words per minute, with the typical range shaded and a marker for this
// answer. The sentence under it says the same thing in words, for screen readers and print.
export function PaceGauge({ wpm, min, max }: { wpm: number; min: number; max: number }) {
  const verdict = paceVerdict(wpm, min, max);
  return (
    <figure className="pace">
      <div className="pace-head">
        <span className="pace-value">
          {Math.round(wpm)} <small>wpm</small>
        </span>
        <span className={`pace-verdict ${verdict.startsWith('within') ? 'is-ok' : ''}`}>
          {verdict}
        </span>
      </div>
      <div className="pace-bar" aria-hidden="true">
        <span
          className="pace-band"
          style={{
            left: barPosition(min),
            width: `calc(${barPosition(max)} - ${barPosition(min)})`,
          }}
        />
        <span className="pace-marker" style={{ left: barPosition(wpm) }} />
      </div>
      <figcaption className="muted small">
        Typical for technical explanations: {min}–{max} words per minute.
      </figcaption>
    </figure>
  );
}
