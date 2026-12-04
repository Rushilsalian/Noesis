import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { AtlasMap } from './atlas-map';
import { DashboardChart, type ChartColors } from './dashboard-chart';
import { Icon } from './icons';
import { LineageMini } from './lineage-mini';
import styles from './preview.module.css';
import { toCssVars, type DirectionTokens, type Scheme } from './types';

export interface DirectionFonts {
  className: string;
  /** CSS value for display headings (a --dp-font-* variable). */
  display: string;
  /** Concrete family list for the canvas chart (canvas cannot read CSS variables). */
  chartFamily: string;
  credits: readonly { family: string; role: string; licence: string }[];
}

const dot = (v: string): CSSProperties => ({ ['--dot' as string]: v }) as CSSProperties;

function ContourBackdrop(): ReactNode {
  const rings = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg className={`${styles.backdrop} ${styles.backdropContour}`} viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {rings.map((i) => (
        <path
          key={i}
          d={`M${-40} ${300 - i * 34} C ${260} ${220 - i * 40}, ${520} ${380 - i * 30}, ${820} ${260 - i * 36} S ${1120} ${180 - i * 30}, ${1260} ${240 - i * 34}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
        />
      ))}
    </svg>
  );
}

function Backdrop({ kind }: { kind: DirectionTokens['flavour']['backdrop'] }): ReactNode {
  if (kind === 'contour') return <ContourBackdrop />;
  return <div className={`${styles.backdrop} ${kind === 'grid' ? styles.backdropGrid : styles.backdropGlow}`} aria-hidden="true" />;
}

function StatTile({ label, value, delta, card }: { label: string; value: string; delta: string; card: string }): ReactNode {
  return (
    <div className={`${styles.card} ${styles.reveal}`} data-card={card}>
      <p className={styles.statLabel}>{label}</p>
      <p className={styles.statValue}>{value}</p>
      <span className={`${styles.badge} ${styles.badgeSuccess}`}>
        <Icon name="trendingUp" size={12} />
        {delta}
      </span>
      <span className={styles.cardMeta}> vs last month</span>
    </div>
  );
}

const SPARK = [61, 63, 62, 66, 68, 67, 71, 73, 72, 76, 79, 82];

function Sparkline(): ReactNode {
  const w = 300;
  const h = 72;
  const min = Math.min(...SPARK) - 2;
  const max = Math.max(...SPARK) + 2;
  const pts = SPARK.map((v, i) => [(i / (SPARK.length - 1)) * w, h - ((v - min) / (max - min)) * h] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg className={styles.spark} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Price index up 6.8 percent over 12 months">
      <polygon points={`0,${h} ${line} ${w},${h}`} style={{ fill: 'color-mix(in oklab, var(--dp-primary) 14%, transparent)' }} />
      <polyline points={line} style={{ fill: 'none', stroke: 'var(--dp-primary)', strokeWidth: 2 }} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const UI_SWATCHES = [
  'background',
  'surface',
  'muted',
  'border',
  'input',
  'foreground',
  'muted-foreground',
  'primary',
  'accent',
  'success',
  'warning',
  'danger',
] as const;

export function DirectionPreview({
  tokens,
  fonts,
  scheme,
}: {
  tokens: DirectionTokens;
  fonts: DirectionFonts;
  scheme: Scheme;
}): ReactNode {
  const c = tokens.color[scheme];
  const style = { ...toCssVars(tokens, scheme), ['--dp-display-family' as string]: fonts.display } as CSSProperties;
  const card = tokens.flavour.card;
  const chartColors: ChartColors = {
    palette: tokens.viz.categorical[scheme],
    text: c.foreground,
    muted: c.mutedForeground,
    grid: c.border,
    background: c.surface,
    radius: tokens.radius.md,
    fontFamily: fonts.chartFamily,
  };
  const base = `/design-preview/${tokens.slug}`;
  const scale = tokens.type.scale;

  return (
    <div className={`${fonts.className} ${styles.root}`} style={style} data-direction={tokens.slug} data-scheme={scheme} data-testid="design-preview">
      <header className={styles.topbar}>
        <div className={`${styles.container} ${styles.topbarInner}`}>
          <div className={styles.wordmark}>
            Noesis
            <span className={styles.wordmarkMeta}>Direction · {tokens.name}</span>
          </div>
          <nav className={styles.topbarNav} aria-label="Preview">
            <Link className={styles.navLink} href="/design-preview">
              All directions
            </Link>
            <div className={styles.toggle} role="group" aria-label="Colour scheme">
              <Link className={styles.toggleItem} href={base} aria-current={scheme === 'light' ? 'page' : undefined}>
                <Icon name="sun" size={14} />
                Light
              </Link>
              <Link className={styles.toggleItem} href={`${base}?scheme=dark`} aria-current={scheme === 'dark' ? 'page' : undefined}>
                <Icon name="moon" size={14} />
                Dark
              </Link>
            </div>
          </nav>
        </div>
      </header>

      <main>
        {/* (a) Marketing hero */}
        <section className={styles.hero} aria-labelledby="dp-hero">
          <Backdrop kind={tokens.flavour.backdrop} />
          <div className={styles.container}>
            <div className={styles.heroGrid} data-align={tokens.flavour.heroAlign}>
              <div>
                <p className={styles.eyebrow} data-case={tokens.flavour.eyebrowCase}>
                  Lineage · Embed · Atlas
                </p>
                <h1 id="dp-hero" className={styles.h1}>
                  See your data <span className={styles.h1Accent}>clearly.</span>
                </h1>
                <p className={styles.lede}>
                  Map what your legacy SQL Server really does, put secure dashboards inside your product, and read
                  property markets micro-market by micro-market.
                </p>
                <div className={styles.ctaRow}>
                  <a className={`${styles.btn} ${styles.btnPrimary}`} href="#dp-dashboard">
                    Start free
                    <Icon name="arrowRight" size={16} />
                  </a>
                  <a className={`${styles.btn} ${styles.btnSecondary}`} href="#dp-tokens">
                    See the tokens
                  </a>
                </div>
                <ul className={styles.chips}>
                  <li className={styles.chip}>
                    <Icon name="network" size={14} />
                    <strong>Lineage</strong> open source
                  </li>
                  <li className={styles.chip}>
                    <Icon name="trendingUp" size={14} />
                    <strong>Embed</strong> multi-tenant
                  </li>
                  <li className={styles.chip}>
                    <Icon name="mapPin" size={14} />
                    <strong>Atlas</strong> Mumbai first
                  </li>
                </ul>
              </div>
              <div className={`${styles.card} ${styles.illus}`} data-card={card}>
                <LineageMini tokens={tokens} />
              </div>
            </div>
          </div>
        </section>

        {/* (b) Embed dashboard card + stat tiles */}
        <section className={styles.section} id="dp-dashboard" aria-labelledby="dp-dash-title">
          <div className={styles.container}>
            <p className={styles.sectionKicker}>Noesis Embed</p>
            <h2 id="dp-dash-title" className={styles.h2}>
              Dashboard card and stat tiles
            </h2>
            <div className={styles.statGrid}>
              <StatTile card={card} label="Monthly active viewers" value="18,240" delta="+12.4%" />
              <StatTile card={card} label="Revenue this quarter" value="₹42.6 L" delta="+8.1%" />
              <StatTile card={card} label="Dashboards live" value="36" delta="+4" />
            </div>
            <div className={styles.chartGrid}>
              <div className={`${styles.card} ${styles.reveal}`} data-card={card}>
                <div className={styles.cardHeader}>
                  <div>
                    <h3 className={styles.cardTitle}>Monthly active viewers by segment</h3>
                    <p className={styles.cardMeta}>Jan–Nov 2026 · all tenants (sample)</p>
                  </div>
                  <span className={styles.badge}>Live</span>
                </div>
                <DashboardChart key={`line-${scheme}`} kind="line" colors={chartColors} />
              </div>
              <div className={`${styles.card} ${styles.reveal}`} data-card={card}>
                <div className={styles.cardHeader}>
                  <div>
                    <h3 className={styles.cardTitle}>Queries by connector</h3>
                    <p className={styles.cardMeta}>Thousands per quarter, stacked</p>
                  </div>
                </div>
                <DashboardChart key={`bar-${scheme}`} kind="bar" colors={chartColors} />
              </div>
            </div>
          </div>
        </section>

        {/* (c) Atlas micro-market panel next to a map */}
        <section className={styles.section} aria-labelledby="dp-atlas-title">
          <div className={styles.container}>
            <p className={styles.sectionKicker}>Noesis Atlas</p>
            <h2 id="dp-atlas-title" className={styles.h2}>
              Micro-market panel
            </h2>
            <div className={styles.atlasGrid}>
              <div className={`${styles.card} ${styles.mapFrame}`} data-card={card}>
                <AtlasMap />
              </div>
              <aside className={styles.card} data-card={card} aria-label="Andheri West details">
                <div className={styles.cardHeader}>
                  <div>
                    <h3 className={styles.panelTitle}>Andheri West</h3>
                    <p className={styles.panelSub}>
                      <Icon name="mapPin" size={14} />
                      Mumbai Suburban · micro-market
                    </p>
                  </div>
                  <span className={styles.badge}>Sample data</span>
                </div>
                <div className={styles.kv}>
                  <div className={styles.kvCell}>
                    <p className={styles.kvLabel}>Median price</p>
                    <p className={styles.kvValue}>₹27,450 / sq ft</p>
                  </div>
                  <div className={styles.kvCell}>
                    <p className={styles.kvLabel}>12-month change</p>
                    <p className={styles.kvValue}>
                      <span className={styles.kvDelta}>+6.8%</span>
                    </p>
                  </div>
                  <div className={styles.kvCell}>
                    <p className={styles.kvLabel}>Registered projects</p>
                    <p className={styles.kvValue}>42</p>
                  </div>
                  <div className={styles.kvCell}>
                    <p className={styles.kvLabel}>Units launched (12 mo)</p>
                    <p className={styles.kvValue}>3,910</p>
                  </div>
                </div>
                <p className={styles.kvLabel}>Price index, last 12 months</p>
                <Sparkline />
                <div className={styles.ctaRow} style={{ marginTop: 16 }}>
                  <a className={`${styles.btn} ${styles.btnPrimary}`} href="#dp-atlas-title">
                    Compare
                  </a>
                  <a className={`${styles.btn} ${styles.btnSecondary}`} href="#dp-atlas-title">
                    Export chart
                  </a>
                </div>
                <p className={styles.source}>Source: MahaRERA project registrations (illustrative fixture) · as of Nov 2026</p>
              </aside>
            </div>
          </div>
        </section>

        {/* Token sheet */}
        <section className={styles.section} id="dp-tokens" aria-labelledby="dp-tokens-title">
          <div className={styles.container}>
            <p className={styles.sectionKicker}>Tokens · {scheme}</p>
            <h2 id="dp-tokens-title" className={styles.h2}>
              {tokens.name}: {tokens.tagline}
            </h2>
            <div className={styles.tokenGrid}>
              <div className={styles.card} data-card={card}>
                <h3 className={styles.cardTitle}>Interface colour</h3>
                <div className={styles.swatchRow}>
                  {UI_SWATCHES.map((k) => (
                    <span key={k} className={styles.swatch}>
                      <span className={styles.swatchChip} style={dot(`var(--dp-${k})`)} />
                      {k}
                    </span>
                  ))}
                </div>
                <h3 className={styles.cardTitle}>Categorical (8)</h3>
                <div className={styles.swatchRow}>
                  {tokens.viz.categorical[scheme].map((v, i) => (
                    <span key={v} className={styles.swatch}>
                      <span className={styles.swatchChip} style={dot(`var(--dp-cat-${i + 1})`)} />
                      <span className={styles.mono}>{v}</span>
                    </span>
                  ))}
                </div>
                <h3 className={styles.cardTitle}>Sequential</h3>
                <div className={styles.rampRow}>
                  {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                    <span key={i} className={styles.rampCell} style={dot(`var(--dp-seq-${i})`)} />
                  ))}
                </div>
                <h3 className={styles.cardTitle}>Diverging</h3>
                <div className={styles.rampRow}>
                  {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                    <span key={i} className={styles.rampCell} style={dot(`var(--dp-div-${i})`)} />
                  ))}
                </div>
              </div>
              <div className={styles.card} data-card={card}>
                <h3 className={styles.cardTitle}>Type</h3>
                <p className={styles.cardMeta}>{fonts.credits.map((f) => `${f.family} (${f.role}, ${f.licence})`).join(' · ')}</p>
                <div style={{ marginTop: 12 }}>
                  <div className={styles.typeRow}>
                    <span className={styles.typeMeta}>h1 {scale.h1}px</span>
                    <span className={styles.h2} style={{ margin: 0, fontSize: 'var(--dp-fs-h1)' }}>
                      Micro-markets
                    </span>
                  </div>
                  <div className={styles.typeRow}>
                    <span className={styles.typeMeta}>h2 {scale.h2}px</span>
                    <span className={styles.h2} style={{ margin: 0 }}>
                      Dataset editor
                    </span>
                  </div>
                  <div className={styles.typeRow}>
                    <span className={styles.typeMeta}>h3 {scale.h3}px</span>
                    <span style={{ fontSize: 'var(--dp-fs-h3)', fontWeight: 600 }}>Tenant column</span>
                  </div>
                  <div className={styles.typeRow}>
                    <span className={styles.typeMeta}>body {scale.body}px</span>
                    <span>Each customer sees only their own rows.</span>
                  </div>
                  <div className={styles.typeRow}>
                    <span className={styles.typeMeta}>small {scale.small}px</span>
                    <span style={{ fontSize: 'var(--dp-fs-small)', color: 'var(--dp-muted-foreground)' }}>
                      Updated 4 minutes ago
                    </span>
                  </div>
                </div>
                <pre className={styles.code}>
                  <span className={styles.codeKw}>SELECT</span> tenant_id, SUM(amount){'\n'}
                  <span className={styles.codeKw}>FROM</span> dbo.Invoice <span className={styles.codeKw}>GROUP BY</span> 1;
                </pre>
                <h3 className={styles.cardTitle} style={{ marginTop: 16 }}>
                  Radius and elevation
                </h3>
                <div className={styles.elevRow}>
                  {(['sm', 'md', 'lg'] as const).map((k) => (
                    <span
                      key={k}
                      className={styles.elevBox}
                      style={{ borderRadius: `var(--dp-radius-${k === 'sm' ? 'md' : k === 'md' ? 'lg' : 'xl'})`, boxShadow: `var(--dp-shadow-${k})` }}
                    >
                      shadow-{k}
                    </span>
                  ))}
                </div>
                <p className={styles.cardMeta} style={{ marginTop: 12 }}>
                  Motion: {tokens.motion.fast}/{tokens.motion.base}/{tokens.motion.slow} ms · {tokens.motion.ease} · reduced motion
                  removes movement and loops.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className={`${styles.container} ${styles.footer}`}>
        Temporary design preview (Phase 4.5 step 3). Sample data only; removed when the direction is chosen.
      </footer>
    </div>
  );
}
