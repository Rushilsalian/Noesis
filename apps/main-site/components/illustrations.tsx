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
