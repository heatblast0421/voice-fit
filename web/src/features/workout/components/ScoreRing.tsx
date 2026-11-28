/** Circular 0-100 form score. */
export function ScoreRing({ score, good, size = 112 }: { score: number; good: boolean; size?: number }) {
  const pct = Math.max(0, Math.min(100, score));
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 110"
      role="img"
      aria-label={`Form score ${pct} out of 100`}
      className="ring-svg"
    >
      <circle cx="55" cy="55" r={r} className="ring-bg" />
      {pct > 0 && (
        <circle
          cx="55"
          cy="55"
          r={r}
          className={good ? 'ring good' : 'ring partial'}
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          transform="rotate(-90 55 55)"
        />
      )}
      <text x="55" y="61" textAnchor="middle" className="ring-text">
        {pct}
      </text>
      <text x="55" y="76" textAnchor="middle" className="ring-sub">
        form
      </text>
    </svg>
  );
}
