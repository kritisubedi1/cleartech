import type { ResumeRun } from '../lib/resumeHistory.ts';
import { TrendChart } from './TrendChart.tsx';

const date = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Resume interviews over time (from this browser). */
export function ResumeProgress({
  runs,
  typical,
}: {
  runs: ResumeRun[];
  typical: { min: number; max: number };
}) {
  const first = runs[0];
  const last = runs[runs.length - 1];
  const change = (a: number, b: number) =>
    b < a ? `down from ${a}` : b > a ? `up from ${a}` : 'same as first';

  return (
    <section className="report-section resume-progress" aria-labelledby="resume-progress-h">
      <div className="section-head">
        <h2 id="resume-progress-h">Resume interviews</h2>
      </div>
      <dl className="metrics">
        <div>
          <dt>Interviews</dt>
          <dd>{runs.length}</dd>
        </div>
        <div>
          <dt>Pace, latest</dt>
          <dd>{last.wordsPerMinute} wpm</dd>
        </div>
        <div>
          <dt>Fillers, latest</dt>
          <dd>{last.fillerCount}</dd>
        </div>
        <div>
          <dt>Unsure phrases, latest</dt>
          <dd>{last.hedgeCount}</dd>
        </div>
      </dl>
      {runs.length > 1 && (
        <p className="muted small">
          Since your first: fillers {change(first.fillerCount, last.fillerCount)}, unsure phrases{' '}
          {change(first.hedgeCount, last.hedgeCount)}.
        </p>
      )}
      {runs.length > 1 && (
        <TrendChart
          points={runs.map((r, n) => ({
            label: `Resume interview ${n + 1}`,
            note: date(r.at),
            value: r.wordsPerMinute,
          }))}
          min={0}
          max={250}
          unit=" wpm"
          band={{
            from: typical.min,
            to: typical.max,
            label: `typical range, ${typical.min}–${typical.max} words per minute`,
          }}
          ariaLabel={`Your pace in ${runs.length} resume interviews, in words per minute.`}
        />
      )}
      <p className="muted small">Kept in this browser only. ClearTech never receives it.</p>
    </section>
  );
}
