// decorative sound wave for the page header: blue bars = content, amber = delivery
const HEIGHTS = [
  30, 52, 40, 70, 46, 88, 60, 34, 74, 96, 58, 42, 80, 64, 36, 90, 54, 72, 44, 66, 38, 84, 50, 62,
  32, 76, 48, 58, 40, 70,
];

export function Wave() {
  return (
    <svg className="wave" viewBox="0 0 300 160" aria-hidden="true" focusable="false">
      {HEIGHTS.map((h, i) => (
        <rect
          key={i}
          className={i % 3 === 2 ? 'd' : 'c'}
          x={i * 10}
          y={80 - h * 0.75}
          width="4"
          height={h * 1.5}
          rx="2"
        />
      ))}
    </svg>
  );
}
