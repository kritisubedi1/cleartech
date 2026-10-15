// The core idea of ClearTech in one picture: two separate lanes that never mix.
export function TwoLanes() {
  return (
    <div className="lanes">
      <section className="lane lane-content" aria-labelledby="lane-content">
        <div>
          <h2 id="lane-content">What you said</h2>
          <p>Scored against the question's rubric</p>
        </div>
        <svg viewBox="0 0 300 34" preserveAspectRatio="xMinYMid meet" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={`translate(${i * 46 + 4} 4)`}>
              <rect
                width="26"
                height="26"
                rx="6"
                fill="none"
                stroke="var(--content)"
                strokeWidth="2.5"
              />
              {i < 3 && (
                <path
                  d="M6 13.5 l5 5 l9 -11"
                  fill="none"
                  stroke="var(--content)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>
          ))}
        </svg>
      </section>
      <section className="lane lane-delivery" aria-labelledby="lane-delivery">
        <div>
          <h2 id="lane-delivery">How you said it</h2>
          <p>Pace, filler words and pauses. Never part of your score</p>
        </div>
        <svg viewBox="0 0 246 34" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M2 17 C14 3 22 31 34 17 S54 5 66 17 S84 27 96 17 L118 17 M124 17 C134 7 142 27 152 17 S170 2 182 17 S200 30 212 17 S232 9 244 17"
            fill="none"
            stroke="var(--delivery-ink)"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </section>
    </div>
  );
}
