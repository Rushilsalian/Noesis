/* Atlas: a stylised hex choropleth over the warm basemap tokens. Illustration only, no real data. */
const HEX_R = 18;
const HEX_W = Math.sqrt(3) * HEX_R;
function hexPath(cx: number, cy: number): string {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return `${(cx + HEX_R * Math.cos(a)).toFixed(1)} ${(cy + HEX_R * Math.sin(a)).toFixed(1)}`;
  });
  return `M${pts.join(' L')} Z`;
}
// Deterministic class per cell (2..7 on the sequential ramp), shaped like a coastal city.
const ATLAS_ROWS = ['..2345..', '.234565.', '.3456763', '..45776.', '..35665.', '...2454.', '....33..'];

export function AtlasIllustration() {
  const cells: { d: string; cls: number }[] = [];
  ATLAS_ROWS.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === '.') return;
      const cx = 40 + c * HEX_W + (r % 2 ? HEX_W / 2 : 0);
      const cy = 34 + r * HEX_R * 1.5;
      cells.push({ d: hexPath(cx, cy), cls: Number(ch) });
    });
  });
  return (
    <figure className="overflow-hidden rounded-lg border border-border bg-card">
      <svg
        viewBox="0 0 360 250"
        role="img"
        aria-label="Illustration: micro-markets on a map, shaded from light to dark by a metric, with a legend"
        className="h-auto w-full"
      >
        <rect width="360" height="250" style={{ fill: 'var(--map-land)' }} />
        <path d="M0 200 C60 185 90 240 160 228 C230 216 260 250 360 232 V250 H0 Z" style={{ fill: 'var(--map-water)' }} />
        <path d="M300 0 C290 60 330 90 310 150 C300 180 330 200 360 205 V0 Z" style={{ fill: 'var(--map-water)' }} />
        <g fill="none" strokeWidth="1" style={{ stroke: 'var(--map-contour)' }}>
          <path d="M-10 60 C80 40 140 90 230 70 S330 30 380 50" />
          <path d="M-10 110 C70 95 150 140 240 118 S330 90 380 100" />
          <path d="M-10 160 C90 150 160 185 250 165 S330 140 380 150" />
        </g>
        <path d="M20 240 L120 120 L220 140 L340 20" fill="none" strokeWidth="3" style={{ stroke: 'var(--map-road)' }} />
        <g strokeWidth="1" style={{ stroke: 'var(--map-boundary)' }}>
          {cells.map((c, i) => (
            <path key={i} d={c.d} style={{ fill: `var(--seq-${c.cls})`, fillOpacity: 0.85 }} />
          ))}
        </g>
      </svg>
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
        <span className="text-small text-muted-foreground">Illustration · micro-markets</span>
        <span className="flex items-center gap-2 text-small text-muted-foreground">
          low
          <span aria-hidden="true" className="flex">
            {[2, 3, 4, 5, 6, 7].map((i) => (
              <span key={i} className="h-2.5 w-5" style={{ background: `var(--seq-${i})` }} />
            ))}
          </span>
          high
        </span>
      </figcaption>
    </figure>
  );
}

/** GitQL: a schema branch leaves main and merges back, drawn on the same map as everything else. */
export function GitqlIllustration() {
  const commits = [
    { x: 60, y: 200, label: 'baseline' },
    { x: 200, y: 80, label: 'add column' },
    { x: 340, y: 80, label: 'add index' },
    { x: 480, y: 200, label: 'merge' },
  ];
  return (
    <figure className="mk-paper flex flex-col overflow-hidden rounded-lg border-2 border-foreground bg-background text-foreground">
      <svg
        viewBox="0 0 560 270"
        role="img"
        aria-label="Diagram: a schema branch leaves main, gets two commits and merges back"
        className="my-auto h-auto w-full"
      >
        <g fill="none" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
          <path d="M60 200 H530" style={{ stroke: 'var(--input)' }} />
          <path
            d="M60 200 H80 L200 80 H340 L460 200 H480"
            pathLength={1}
            className="mk-draw"
            style={{ stroke: 'var(--line-gitql)' }}
          />
        </g>
        {commits.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r={11} strokeWidth={6} style={{ fill: 'var(--background)', stroke: 'var(--foreground)' }} />
            <text
              x={c.x}
              y={c.y < 100 ? c.y - 30 : c.y + 36}
              textAnchor="middle"
              style={{ fill: 'var(--foreground)', fontSize: 17, fontWeight: 600 }}
            >
              {c.label}
            </text>
          </g>
        ))}
        <text x="270" y="232" textAnchor="middle" style={{ fill: 'var(--muted-foreground)', fontSize: 16 }}>
          main
        </text>
      </svg>
      <figcaption className="border-t-2 border-foreground px-5 py-4">
        <code className="font-mono text-small font-semibold">gitql plan --to main</code>
        <p className="mt-1 text-small text-muted-foreground">
          Writes the migration SQL and a risk report. Nothing runs until you apply it.
        </p>
      </figcaption>
    </figure>
  );
}
