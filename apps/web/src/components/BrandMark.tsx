// two "level meter" bars: blue for what you said, amber for how you said it
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="8" y="7" width="4.5" height="14" rx="2.25" fill="var(--content)" />
      <rect x="15.5" y="11" width="4.5" height="10" rx="2.25" fill="var(--delivery-ink)" />
    </svg>
  );
}
