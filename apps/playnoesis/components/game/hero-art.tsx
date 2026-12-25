/** Decorative animated lineage graph with one broken node. Pure SVG, token colours only. */
export function HeroGraph({ className }: { className?: string }) {
  const nodes = [
    { x: 20, y: 30, c: 'fill-chart-3' },
    { x: 20, y: 120, c: 'fill-chart-3' },
    { x: 20, y: 210, c: 'fill-chart-4' },
    { x: 170, y: 75, c: 'fill-chart-2' },
    { x: 170, y: 175, c: 'fill-chart-2' },
    { x: 320, y: 120, c: 'fill-chart-3' },
    { x: 470, y: 60, c: 'fill-chart-1' },
    { x: 470, y: 180, c: 'fill-chart-2' },
  ];
  const edges: [number, number][] = [
    [0, 3], [1, 3], [1, 4], [2, 4], [3, 5], [4, 5], [5, 6], [5, 7],
  ];
  const W = 110;
  const H = 34;
  return (
    <svg viewBox="0 0 600 260" className={className} aria-hidden>
      {edges.map(([a, b]) => {
        const s = nodes[a]!;
        const t = nodes[b]!;
        const x1 = s.x + W;
        const y1 = s.y + H / 2;
        const x2 = t.x;
        const y2 = t.y + H / 2;
        return (
          <path
            key={`${a}-${b}`}
            d={`M${x1},${y1} C${x1 + 30},${y1} ${x2 - 30},${y2} ${x2},${y2}`}
            fill="none"
            strokeWidth={2}
            className={b === 4 || a === 4 ? 'pn-edge-flow stroke-danger' : 'pn-edge-flow stroke-primary'}
          />
        );
      })}
      {nodes.map((n, i) => (
        <g key={i} transform={`translate(${n.x},${n.y})`}>
          <rect width={W} height={H} rx={7} className={i === 4 ? 'fill-card stroke-danger' : 'fill-card stroke-border'} strokeWidth={i === 4 ? 2 : 1} />
          <rect width={5} height={H} rx={2} className={n.c} />
          <rect x={14} y={10} width={i === 4 ? 50 : 60 + ((i * 13) % 25)} height={5} rx={2.5} className="fill-muted-foreground/50" />
          <rect x={14} y={20} width={40 + ((i * 7) % 30)} height={5} rx={2.5} className="fill-muted-foreground/30" />
        </g>
      ))}
      <g transform="translate(272,170)">
        <g className="pn-pulse">
          <circle r={13} className="fill-danger" />
          <text y={5} textAnchor="middle" className="fill-danger-foreground font-mono text-[15px] font-bold">!</text>
        </g>
      </g>
    </svg>
  );
}

/** Decorative embed dashboard with a tenant lock. */
export function HeroDashboard({ className }: { className?: string }) {
  const bars = [62, 88, 45, 74, 96, 58];
  return (
    <svg viewBox="0 0 300 170" className={className} aria-hidden>
      <rect x={1} y={1} width={298} height={168} rx={12} className="fill-card stroke-border" />
      <rect x={1} y={1} width={298} height={24} rx={12} className="fill-muted" />
      {[16, 30, 44].map((x) => (
        <circle key={x} cx={x} cy={13} r={4} className="fill-muted-foreground/40" />
      ))}
      <rect x={18} y={40} width={80} height={44} rx={8} className="fill-primary/15 stroke-primary/50" />
      <rect x={28} y={52} width={40} height={6} rx={3} className="fill-muted-foreground/50" />
      <rect x={28} y={64} width={56} height={10} rx={3} className="fill-primary" />
      {bars.map((h, i) => (
        <rect
          key={i}
          x={120 + i * 26}
          y={150 - h}
          width={16}
          height={h}
          rx={3}
          className={i % 2 ? 'fill-chart-2' : 'fill-chart-1'}
        />
      ))}
      <g transform="translate(58,128)">
        <g className="pn-bob">
          <circle r={20} className="fill-success/20 stroke-success" strokeWidth={2} />
          <rect x={-8} y={-3} width={16} height={12} rx={2} className="fill-success" />
          <path d="M-5 -3v-4a5 5 0 0 1 10 0v4" fill="none" strokeWidth={2.5} className="stroke-success" />
        </g>
      </g>
    </svg>
  );
}
