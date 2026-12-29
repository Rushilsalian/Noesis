import { cn } from '@noesis/ui/lib/cn';
import { EMBED_DATASETS } from '../../lib/embed/datasets';
import { formatInr } from '../../lib/embed/format';
import { indexGraph, layoutGraph, NODE_H, NODE_W } from '../../lib/lineage/graph';
import { LINEAGE_DATASETS } from '../../lib/lineage/datasets';
import { KIND_META, splitName } from '../lineage/lineage-graph';

/** The map the player just rendered. */
export function LineageFinale() {
  const dataset = LINEAGE_DATASETS[0]!;
  const { nodes, width, height } = layoutGraph(indexGraph(dataset.nodes, dataset.edges));
  const at = new Map(nodes.map((n) => [n.node.id, n] as const));
  return (
    <figure className="mt-4">
      <div tabIndex={0} role="group" aria-label="Lineage map, scrolls sideways" className="overflow-x-auto rounded-lg border bg-background/70 focus-visible:outline-2 focus-visible:outline-ring">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[44rem]" role="img" aria-label={`Map of ${dataset.database}: ${dataset.nodes.length} objects and ${dataset.edges.length} dependencies`}>
          {dataset.edges.map((e) => {
            const a = at.get(e.from)!;
            const b = at.get(e.to)!;
            const [x1, y1, x2, y2] = [a.x + NODE_W / 2, a.y + NODE_H, b.x + NODE_W / 2, b.y];
            const mid = (y1 + y2) / 2;
            return <path key={`${e.from}${e.to}`} d={`M${x1} ${y1}C${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`} className={cn('fill-none stroke-primary/60', e.kind === 'fk' && 'stroke-border')} strokeWidth={1.5} />;
          })}
          {nodes.map(({ node, x, y }) => (
            <g key={node.id} transform={`translate(${x} ${y})`}>
              <rect width={NODE_W} height={NODE_H} rx={8} className="fill-card stroke-border" />
              <rect width={5} height={NODE_H} rx={2.5} className={KIND_META[node.kind].bar} />
              <text x={14} y={18} className="fill-muted-foreground font-mono text-[10px]">{splitName(node.id)[0]}</text>
              <text x={14} y={34} className="fill-foreground font-mono text-[12px] font-semibold">{splitName(node.id)[1]}</text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="mt-2 text-caption text-muted-foreground">lineage.html for {dataset.database}: your map for the next level.</figcaption>
    </figure>
  );
}

/** The embedded dashboard, filtered to the signed-in clinic. */
export function EmbedFinale() {
  const dataset = EMBED_DATASETS[0]!;
  const tenant = dataset.tenants[0]!;
  const rows = dataset.fact.rows.filter((r) => r.tenant === tenant.value);
  const totals = [...new Set(rows.map((r) => r.dim))].map((dim) => ({
    dim,
    total: rows.reduce((sum, r) => (r.dim === dim ? sum + r.amount : sum), 0),
  }));
  const top = Math.max(...totals.map((t) => t.total));
  return (
    <figure className="mt-4 max-w-xl rounded-lg border bg-background/70 p-4">
      <p className="text-small font-semibold">Fees by doctor</p>
      <ul className="mt-3 space-y-2">
        {totals.map((t) => (
          <li key={t.dim} className="grid grid-cols-[6rem_1fr_5rem] items-center gap-3 text-small">
            <span>{t.dim}</span>
            <span aria-hidden className="h-3 rounded-r-sm bg-chart-1" style={{ width: `${(t.total / top) * 100}%` }} />
            <span className="text-right font-mono tabular-nums">{formatInr(t.total)}</span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-caption text-muted-foreground">
        ClinicFlow, signed in as {tenant.name}. The other {dataset.tenants.length - 1} clinics’ rows never left the server.
      </figcaption>
    </figure>
  );
}
