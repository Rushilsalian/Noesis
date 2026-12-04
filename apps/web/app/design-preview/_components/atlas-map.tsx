import type { CSSProperties, ReactNode } from 'react';
import styles from './preview.module.css';

// Stylised, not-to-scale geometry. No tiles or network requests: this only shows how the basemap
// tokens (water, land, roads, labels) and the sequential ramp read together.

interface Market {
  name: string;
  points: string;
  label: [number, number];
  /** 1..7 index into the sequential ramp (median price per sq ft class). */
  cls: number;
}

const LAND = '150,16 436,16 470,118 452,250 392,384 252,392 198,332 166,252 124,182 112,92';

const MARKETS: readonly Market[] = [
  { name: 'Borivali', points: '150,16 300,16 292,96 140,102 112,92', label: [210, 60], cls: 2 },
  { name: 'Goregaon', points: '300,16 436,16 462,106 292,96', label: [372, 58], cls: 3 },
  { name: 'Andheri West', points: '140,102 292,96 282,182 162,202 124,182', label: [206, 146], cls: 5 },
  { name: 'Andheri East', points: '292,96 462,106 458,192 282,182', label: [372, 144], cls: 4 },
  { name: 'Bandra', points: '162,202 282,182 272,272 186,292 166,252', label: [222, 238], cls: 7 },
  { name: 'BKC–Kurla', points: '282,182 458,192 452,250 418,302 272,272', label: [362, 236], cls: 6 },
  { name: 'Worli', points: '186,292 272,272 418,302 392,384 252,392 198,332', label: [292, 336], cls: 7 },
];

const PROJECTS: readonly [number, number][] = [
  [176, 128], [228, 118], [252, 164], [196, 170], [338, 126], [214, 250], [318, 222], [300, 352],
];

export const RAMP_LABELS = ['₹12k', '₹40k+'] as const;

export function AtlasMap(): ReactNode {
  const dot = (v: string): CSSProperties => ({ ['--dot' as string]: v }) as CSSProperties;
  return (
    <>
      <svg
        className={styles.map}
        viewBox="0 0 560 410"
        role="img"
        aria-label="Map of seven Mumbai micro-markets shaded by median price per square foot; Andheri West is selected."
      >
        <rect width="560" height="410" style={{ fill: 'var(--dp-map-water)' }} />
        <polygon points={LAND} style={{ fill: 'var(--dp-map-land)' }} />
        {MARKETS.map((m) => (
          <polygon
            key={m.name}
            points={m.points}
            style={{ fill: `var(--dp-seq-${m.cls})`, fillOpacity: 0.92, stroke: 'var(--dp-map-land)', strokeWidth: 1.5 }}
          />
        ))}
        <polyline points="206,22 214,200 236,388" style={{ fill: 'none', stroke: 'var(--dp-map-road)', strokeWidth: 3, strokeOpacity: 0.85 }} />
        <polyline points="368,22 352,200 322,378" style={{ fill: 'none', stroke: 'var(--dp-map-road)', strokeWidth: 3, strokeOpacity: 0.85 }} />
        <polygon
          points={MARKETS[2]?.points ?? ''}
          style={{ fill: 'none', stroke: 'var(--dp-primary)', strokeWidth: 3, strokeLinejoin: 'round' }}
        />
        {PROJECTS.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={5} style={{ fill: 'var(--dp-cat-2)', stroke: 'var(--dp-surface)', strokeWidth: 2 }} />
        ))}
        {MARKETS.map((m) => (
          <text key={m.name} x={m.label[0]} y={m.label[1]} textAnchor="middle" className={styles.mapLabel}>
            {m.name}
          </text>
        ))}
        <text x="40" y="250" style={{ fill: 'var(--dp-map-label)', fontSize: 11, fontStyle: 'italic' }}>
          Arabian Sea
        </text>
      </svg>
      <div className={styles.mapLegend} aria-hidden="true">
        Median ₹ / sq ft
        <div className={styles.ramp}>
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <span key={i} className={styles.rampStep} style={dot(`var(--dp-seq-${i})`)} />
          ))}
        </div>
        <div className={styles.rampLabels}>
          <span>{RAMP_LABELS[0]}</span>
          <span>{RAMP_LABELS[1]}</span>
        </div>
      </div>
      <span className={styles.mapAttribution}>Sample geometry · not to scale</span>
    </>
  );
}
