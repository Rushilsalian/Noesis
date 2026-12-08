import { Search } from 'lucide-react';
import { ChartSvg } from './chart-svg';
import { heroLineage, heroViewersChart } from './generated';
import { LineageGraph, LineageLegend, NODE_COLOUR } from './lineage-graph';

const fmt = new Intl.NumberFormat('en-IN');

/** Detail panel for the selected procedure, as the viewer shows it (data from the fixture). */
export function DetailPanel() {
  const d = heroLineage.detail;
  const rows: { label: string; items: string[] }[] = [
    { label: 'Reads', items: d.reads },
    { label: 'Writes', items: d.writes },
    { label: 'Called by', items: d.calledBy },
  ];
  return (
    <div className="flex h-full flex-col gap-4 p-5 text-small">
      <div>
        <p className="flex items-center gap-1.5 font-mono text-caption text-muted-foreground">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: NODE_COLOUR[d.type] }} />
          {d.type} · {d.schema}
        </p>
        <p className="mt-1 font-mono text-sm font-medium text-foreground">{d.name}</p>
      </div>
      {rows.map((r) => (
        <div key={r.label}>
          <p className="text-caption font-medium uppercase tracking-wider text-muted-foreground">{r.label}</p>
          <ul className="mt-1.5 grid gap-1">
            {r.items.map((i) => (
              <li key={i} className="truncate font-mono text-caption text-foreground">
                {i}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="min-h-0">
        <p className="text-caption font-medium uppercase tracking-wider text-muted-foreground">Business rules</p>
        <ul className="mt-1.5 grid gap-1.5">
          {d.rules.map((r) => (
            <li
              key={r.sql}
              className="rounded-md border border-border bg-muted/60 px-2 py-1.5 font-mono text-caption leading-snug text-foreground"
            >
              <span className="text-highlight">{r.kind}</span> {r.sql}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The selected-object panel on its own, framed as in the viewer (used outside the hero). */
export function ProcedureCard() {
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-card shadow-lg">
      <figcaption className="flex items-center justify-between gap-3 border-b border-border px-5 py-3 font-mono text-caption text-muted-foreground">
        <span>
          <span className="text-foreground">Selected object</span> · sample scan
        </span>
        <span aria-hidden="true" className="rounded-sm border border-border px-1.5">esc</span>
      </figcaption>
      <DetailPanel />
    </figure>
  );
}

/** Embed card: KPI plus the SSR area chart (sample data). */
export function ViewersCard({ className }: { className?: string }) {
  const c = heroViewersChart;
  return (
    <figure className={className}>
      <div className="rounded-xl border border-border bg-card p-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <figcaption>
            <p className="text-caption font-medium text-muted-foreground">Monthly active viewers</p>
            <p className="mt-0.5 font-display text-h2 font-medium tabular-nums text-foreground">{fmt.format(c.latest)}</p>
          </figcaption>
          <span className="rounded-full border border-border px-2 py-0.5 font-mono text-caption text-muted-foreground">
            sample data
          </span>
        </div>
        <ul className="mt-2 flex gap-4 font-mono text-caption text-muted-foreground">
          {c.series.map((s, i) => (
            <li key={s} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-0.5 w-3 rounded-full"
                style={{ background: i === 0 ? 'var(--chart-1)' : 'var(--chart-3)' }}
              />
              {s}
            </li>
          ))}
        </ul>
        <ChartSvg
          chart={c}
          label="Area chart, sample data: monthly active viewers for clinics and schools, April to November 2026, rising for both."
          className="mt-2"
        />
      </div>
    </figure>
  );
}

/**
 * Home hero visual: a Lineage viewer window (graph + detail panel) and a floating Embed chart card.
 * Everything is static SVG/HTML rendered on the server.
 */
export function HeroVisual() {
  return (
    <div className="relative pb-0 lg:pb-16">
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-lg ring-1 ring-primary/10">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="flex gap-1.5">
              <span className="size-2 rounded-full bg-input/50" />
              <span className="size-2 rounded-full bg-input/50" />
              <span className="size-2 rounded-full bg-input/50" />
            </span>
            <p className="truncate text-caption text-muted-foreground">
              <span className="font-medium text-foreground">Lineage by Noesis</span> · lineage.json · sample scan
            </p>
          </div>
          <p
            aria-hidden="true"
            className="hidden items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-caption text-muted-foreground sm:flex"
          >
            <Search className="size-3.5" />
            Search objects
            <kbd className="rounded-sm border border-border px-1">/</kbd>
          </p>
        </div>
        <div className="grid lg:grid-cols-[1fr_17rem]">
          <div className="mk-grid relative min-w-0 overflow-hidden bg-background p-4 sm:p-6">
            <div className="-mx-1 overflow-hidden">
              <LineageGraph idPrefix="hero-graph" className="min-w-[560px] sm:min-w-0" />
            </div>
            <LineageLegend className="mt-4 lg:justify-end" />
          </div>
          <aside aria-label="Selected object" className="hidden border-l border-border lg:block">
            <DetailPanel />
          </aside>
        </div>
      </div>
      <ViewersCard className="mx-auto mt-6 w-full max-w-sm lg:absolute lg:-bottom-6 lg:-left-10 lg:mt-0 lg:w-[22rem]" />
    </div>
  );
}
