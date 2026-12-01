import { useId, useState } from 'react';

export interface TrendPoint {
  /** what the tooltip and the table call this point, e.g. the question title */
  label: string;
  /** a short date or note shown under the label */
  note: string;
  value: number;
}

// One series over time: a 2px line, round markers and a tooltip on hover or keyboard focus.
// Single series, so no legend: the heading names it. The page shows the same numbers as a list.
export function TrendChart({
  points,
  min,
  max,
  unit,
  band,
  ariaLabel,
}: {
  points: TrendPoint[];
  min: number;
  max: number;
  unit: string;
  /** an optional shaded range, like the typical pace */
  band?: { from: number; to: number; label: string };
  ariaLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const W = 640;
  const H = 220;
  const pad = { top: 12, right: 16, bottom: 28, left: 40 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const x = (i: number) =>
    pad.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) =>
    pad.top + innerH - ((Math.min(Math.max(v, min), max) - min) / (max - min)) * innerH;
  const ticks = [min, min + (max - min) / 2, max];
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const tip = active === null ? null : points[active];

  return (
    <div className="trend">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        // group (not img) so each point can get keyboard focus
        role="group"
        aria-labelledby={`${id}-t`}
        className="trend-svg"
        onMouseLeave={() => setActive(null)}
      >
        <title id={`${id}-t`}>{ariaLabel}</title>
        {band && (
          <rect
            className="trend-band"
            x={pad.left}
            width={innerW}
            y={y(band.to)}
            height={Math.max(0, y(band.from) - y(band.to))}
          />
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line className="trend-grid" x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} />
            <text className="trend-tick" x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {active !== null && (
          <line
            className="trend-cross"
            x1={x(active)}
            x2={x(active)}
            y1={pad.top}
            y2={pad.top + innerH}
          />
        )}
        {points.length > 1 && <path className="trend-line" d={path} />}
        {points.map((p, i) => (
          <g key={i}>
            <circle
              className={active === i ? 'trend-dot is-on' : 'trend-dot'}
              cx={x(i)}
              cy={y(p.value)}
              r={active === i ? 6 : 4.5}
            />
            {/* a bigger, invisible target, so the point is easy to hover or tap */}
            <circle
              className="trend-hit"
              cx={x(i)}
              cy={y(p.value)}
              r={14}
              tabIndex={0}
              role="img"
              aria-label={`${p.label}, ${p.note}: ${Math.round(p.value)}${unit}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          </g>
        ))}
        <text className="trend-tick" x={pad.left} y={H - 6}>
          First
        </text>
        <text className="trend-tick" x={W - pad.right} y={H - 6} textAnchor="end">
          Latest
        </text>
      </svg>
      {tip && active !== null && (
        <div
          className={`trend-tip ${x(active) > W * 0.7 ? 'is-left' : x(active) < W * 0.3 ? 'is-right' : ''}`}
          style={{ left: `${(x(active) / W) * 100}%`, top: `${(y(tip.value) / H) * 100}%` }}
          aria-hidden="true"
        >
          <strong>
            {Math.round(tip.value)}
            {unit}
          </strong>
          <span>{tip.label}</span>
          <span className="muted">{tip.note}</span>
        </div>
      )}
      {band && <p className="muted small trend-band-note">Shaded: {band.label}</p>}
    </div>
  );
}
