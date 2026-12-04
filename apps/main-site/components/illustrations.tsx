import type { CSSProperties } from 'react';
import { ChartSvg } from './visuals/chart-svg';
import { heroRegionsChart } from './visuals/generated';
import { LineageGraph, LineageLegend } from './visuals/lineage-graph';

/** Lineage product visual: the same fixture graph as the home hero, framed as the viewer canvas. */
export function LineageIllustration({ idPrefix = 'lineage-graph' }: { idPrefix?: string }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-card shadow-lg">
      <figcaption className="border-b border-border px-4 py-2.5 font-mono text-caption text-muted-foreground">
        <span className="text-foreground">lineage.json</span> · sample scan · legacy nightly batch
      </figcaption>
      <div className="mk-grid bg-background p-4 sm:p-5">
        <div className="overflow-hidden">
          <LineageGraph idPrefix={idPrefix} className="min-w-[520px] sm:min-w-0" />
        </div>
        <LineageLegend className="mt-3" />
      </div>
    </figure>
  );
}

/** Embed product visual: a fictional host app shell with an embedded dashboard (sample data). */
export function EmbedIllustration() {
  return (
    <figure aria-label="A dashboard embedded inside a host application, with sample data" className="relative">
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-lg">
        <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
          <span aria-hidden="true" className="flex gap-1.5">
            <span className="size-2 rounded-full bg-input/50" />
            <span className="size-2 rounded-full bg-input/50" />
            <span className="size-2 rounded-full bg-input/50" />
          </span>
          <span className="font-mono text-caption text-muted-foreground">your-app.example / reports</span>
        </div>
        <div className="grid grid-cols-[3.5rem_1fr] sm:grid-cols-[8rem_1fr]">
          <div aria-hidden="true" className="flex flex-col gap-2 border-r border-border bg-muted/40 p-3">
            <span className="h-2 w-full rounded-sm bg-border" />
            <span className="h-2 w-4/5 rounded-sm bg-primary/40" />
            <span className="h-2 w-3/5 rounded-sm bg-border" />
            <span className="h-2 w-4/5 rounded-sm bg-border" />
          </div>
          <div className="min-w-0 p-3 sm:p-4">
            <div className="rounded-lg border border-dashed border-primary/50 p-3">
              <p className="font-mono text-caption text-primary">&lt;noesis-dashboard&gt;</p>
              <div className="mt-2 grid gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-caption font-medium text-muted-foreground">Orders</p>
                    <p className="mt-1 font-display text-h2 font-medium tabular-nums">
                      {new Intl.NumberFormat('en-IN').format(heroRegionsChart.total)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-caption font-medium text-muted-foreground">Top region</p>
                    <p className="mt-1 font-display text-h2 font-medium">{heroRegionsChart.top}</p>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-caption font-medium text-muted-foreground">Orders by region</p>
                    <span className="rounded-full border border-border px-2 py-0.5 font-mono text-caption text-muted-foreground">
                      sample data
                    </span>
                  </div>
                  <ChartSvg
                    chart={heroRegionsChart}
                    label="Bar chart, sample data: orders by region, West highest, then South, North and East."
                    className="mt-2"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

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
    <figure className="overflow-hidden rounded-xl border border-border bg-card shadow-lg">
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
        <span className="font-mono text-caption text-muted-foreground">Illustration · micro-markets</span>
        <span className="flex items-center gap-2 font-mono text-caption text-muted-foreground">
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

/** GitQL: a schema branch splitting from main and merging back, then a plan before apply. */
export function GitqlIllustration() {
  const commits = [
    { x: 40, y: 120, label: 'baseline', main: true },
    { x: 120, y: 120, label: '', main: true },
    { x: 170, y: 56, label: 'add column', main: false },
    { x: 250, y: 56, label: 'add index', main: false },
    { x: 330, y: 120, label: 'merge', main: true },
  ];
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-card shadow-lg">
      <svg
        viewBox="0 0 400 170"
        role="img"
        aria-label="Diagram: a schema branch splits from main, gets two commits and merges back"
        className="h-auto w-full bg-background"
      >
        <g fill="none" strokeWidth="2" strokeLinecap="round">
          <path d="M20 120 H380" style={{ stroke: 'var(--input)' }} />
          <path
            d="M120 120 C150 120 140 56 170 56 H250 C290 56 300 120 330 120"
            className="mk-draw"
            style={{ stroke: 'var(--primary)', '--mk-dash': 260 } as CSSProperties}
          />
        </g>
        {commits.map((c) => (
          <g key={`${c.x}-${c.y}`}>
            <circle
              cx={c.x}
              cy={c.y}
              r={7}
              strokeWidth={2}
              style={{ fill: 'var(--card)', stroke: c.main ? 'var(--input)' : 'var(--primary)' }}
            />
            {c.label ? (
              <text
                x={c.x}
                y={c.main ? c.y + 26 : c.y - 18}
                textAnchor="middle"
                className="font-mono"
                style={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
              >
                {c.label}
              </text>
            ) : null}
          </g>
        ))}
        <text x="20" y="104" className="font-mono" style={{ fill: 'var(--muted-foreground)', fontSize: 11 }}>
          main
        </text>
      </svg>
      <figcaption className="border-t border-border px-4 py-3 font-mono text-caption leading-relaxed text-muted-foreground">
        <span className="text-foreground">gitql plan --to main</span>
        <br />
        migration SQL and a risk report; nothing runs
      </figcaption>
    </figure>
  );
}
