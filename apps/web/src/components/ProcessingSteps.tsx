import { STAGES } from '../lib/answer-progress.ts';

// Uploading -> Transcribing -> Scoring -> Done, so students can see the answer is moving
export function ProcessingSteps({ current }: { current: number }) {
  if (current < 0) return null;
  return (
    <ol className="stages" aria-label="Answer progress">
      {STAGES.map((label, i) => {
        const state =
          i < current || current === STAGES.length - 1 ? 'done' : i === current ? 'now' : 'next';
        return (
          <li
            key={label}
            className={`stage stage-${state}`}
            aria-current={state === 'now' ? 'step' : undefined}
          >
            <span className="stage-dot" aria-hidden="true" />
            {label}
            {state === 'done' && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}
