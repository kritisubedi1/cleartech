/** Our AI grader: a small robot holding the blue marker. Drawn for ClearTech. */
export function MarkerBot({ className }: { className?: string }) {
  return (
    <svg className={`marker-bot ${className ?? ''}`} viewBox="0 0 120 130" aria-hidden="true">
      {/* antenna */}
      <path className="mb-line" d="M60 18 V 30" />
      <circle className="mb-light" cx="60" cy="13" r="5" />
      {/* head */}
      <rect className="mb-body" x="28" y="30" width="64" height="46" rx="16" />
      <rect className="mb-face" x="38" y="40" width="44" height="26" rx="10" />
      <g className="mb-eyes">
        <circle cx="51" cy="53" r="4" />
        <circle cx="69" cy="53" r="4" />
      </g>
      <path className="mb-line" d="M54 61 C 57 64, 63 64, 66 61" />
      {/* ears */}
      <rect className="mb-body" x="20" y="44" width="8" height="18" rx="4" />
      <rect className="mb-body" x="92" y="44" width="8" height="18" rx="4" />
      {/* body */}
      <rect className="mb-body" x="36" y="80" width="48" height="38" rx="12" />
      <path className="mb-line" d="M50 96 H 70" />
      {/* arm holding the marker */}
      <g className="mb-arm">
        <path className="mb-line" d="M84 92 C 96 90, 102 82, 104 72" />
        <rect className="mb-marker" x="98" y="44" width="10" height="28" rx="3" transform="rotate(18 103 58)" />
        <path className="mb-tip" d="M99 46 L 103 36 L 108 47 Z" transform="rotate(18 103 58)" />
      </g>
      <path className="mb-line" d="M36 94 C 26 96, 22 104, 24 112" />
    </svg>
  );
}
