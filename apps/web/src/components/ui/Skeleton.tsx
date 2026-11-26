// Grey placeholders in the shape of the page that is loading, so the layout doesn't jump when
// the data arrives. Screen readers hear the label once instead of the shapes.
type Block = 'title' | 'line' | 'short' | 'card' | 'tile';

const SHAPES: Record<'report' | 'progress', Block[]> = {
  report: ['short', 'title', 'card', 'line', 'line', 'card', 'card'],
  progress: ['short', 'title', 'tile', 'card', 'card'],
};

export function Skeleton({ shape, label }: { shape: keyof typeof SHAPES; label: string }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {SHAPES[shape].map((b, i) =>
        b === 'tile' ? (
          <div key={i} className="sk-tiles" aria-hidden="true">
            <span className="sk sk-tile" />
            <span className="sk sk-tile" />
            <span className="sk sk-tile" />
            <span className="sk sk-tile" />
          </div>
        ) : (
          <span key={i} className={`sk sk-${b}`} aria-hidden="true" />
        ),
      )}
    </div>
  );
}
