/** A teacher's mark in the margin: tick for full marks, slash for partly met, cross for not met. */
export function MarginMark({ result }: { result: 'full' | 'partial' | 'none' }) {
  return (
    <svg className="margin-mark" viewBox="0 0 28 28" aria-hidden="true">
      {result === 'full' && <path pathLength={1} d="M4 15.5 C 7 17.5, 9 20, 10.5 23 C 14 14, 18 8.5, 24.5 4" />}
      {result === 'partial' && <path pathLength={1} d="M6 22.5 C 11 16, 16 10.5, 22 5" />}
      {result === 'none' && (
        <>
          <path pathLength={1} d="M6 6 C 11 11, 16 16.5, 22.5 22.5" />
          <path pathLength={1} d="M22 5.5 C 16.5 11, 11 16.5, 5.5 22.5" />
        </>
      )}
    </svg>
  );
}
