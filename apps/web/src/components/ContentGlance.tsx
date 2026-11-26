import type { CriterionResult } from '@cleartech/shared';

// A quick summary of the technical part only: what you covered and what to work on.
// Delivery stays out of it on purpose, so pace or fillers never look like part of the score.
export function ContentGlance({
  criteria,
  onJump,
}: {
  criteria: CriterionResult[];
  onJump: (key: string) => void;
}) {
  const covered = criteria.filter((c) => c.pointsAwarded === c.pointsPossible);
  const toWork = criteria.filter((c) => c.pointsAwarded < c.pointsPossible);

  return (
    <div className="glance">
      <div className="glance-col">
        <h3>What you covered</h3>
        {covered.length ? (
          <ul>
            {covered.map((c) => (
              <li key={c.key}>
                <button type="button" className="link-button" onClick={() => onJump(c.key)}>
                  {c.description}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Nothing got full marks this time. The tips below show how.</p>
        )}
      </div>
      <div className="glance-col">
        <h3>To work on</h3>
        {toWork.length ? (
          <ul>
            {toWork.map((c) => (
              <li key={c.key}>
                <button type="button" className="link-button" onClick={() => onJump(c.key)}>
                  {c.description}
                </button>
                <span className="glance-pts">
                  {c.pointsAwarded} / {c.pointsPossible}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Nothing. You got full marks on every point.</p>
        )}
      </div>
    </div>
  );
}
