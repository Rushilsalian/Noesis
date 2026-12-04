#!/usr/bin/env node
/**
 * Generates the home/product hero visuals at authoring time and writes them to
 * `components/visuals/generated.ts` (committed). The site build then inlines them as static SVG:
 * zero client JS and no layout or chart library in the main-site bundle.
 *
 * - Lineage: a subgraph of the CLI test fixture (tools/lineage-cli/tests/fixtures/expected/lineage.json)
 *   laid out with elkjs (the same layered algorithm the viewer uses).
 * - Charts: @noesis/charts option builders rendered by ECharts SSR (`renderer: 'svg', ssr: true`) with
 *   the token-variable theme, so the SVG follows light/dark through CSS variables. Sample data only.
 *
 * elkjs and echarts are resolved from the workspace packages that already depend on them
 * (packages/lineage-viewer, packages/charts); main-site adds no dependency.
 *
 * Usage (repo root):
 *   node --import ./apps/main-site/scripts/ts-resolve.mjs apps/main-site/scripts/gen-hero-visuals.mjs [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const outFile = join(here, '../components/visuals/generated.ts');
const fixture = join(root, 'tools/lineage-cli/tests/fixtures/expected/lineage.json');

const fromPkg = (pkg, spec) => pathToFileURL(createRequire(join(root, pkg, 'package.json')).resolve(spec)).href;

// ---------------------------------------------------------------- Lineage subgraph + ELK layout

/** The nightly order batch of the fixture's legacy schema: sources, procedures and the tables they write. */
const PICK = [
  '[sales].[salesorderheader]',
  '[sales].[customer]',
  '[production].[product]',
  '[legacy].[sp_x_nightly_batch]',
  '[legacy].[usp_cust_agg_all]',
  '[legacy].[usp_ld_stg_ord]',
  '[legacy].[usp_mrg_cust_agg]',
  '[legacy].[usp_sel_into_snap]',
  '[legacy].[usp_del_stale_stg]',
  '[legacy].[vw_cst_ttl]',
  '[legacy].[stg_ord_x]',
  '[legacy].[tbl_cust_agg]',
  '[legacy].[tbl_prod_snap]',
  '[legacy].[tbl_audit_log]',
];
/** Edges on the highlighted path (beam): order header -> staging load -> staging table, and the merge. */
const ACTIVE = new Set([
  'reads:[sales].[salesorderheader]->[legacy].[usp_ld_stg_ord]',
  'writes:[legacy].[usp_ld_stg_ord]->[legacy].[stg_ord_x]',
  'reads:[sales].[salesorderheader]->[legacy].[usp_mrg_cust_agg]',
  'writes:[legacy].[usp_mrg_cust_agg]->[legacy].[tbl_cust_agg]',
]);
const SELECTED = '[legacy].[usp_ld_stg_ord]';

const CHAR_W = 6.7; // Plex Mono 11px advance, rounded up
const NODE_H = 30;

function polylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return Math.ceil(len);
}

const r1 = (n) => Math.round(n * 10) / 10;

async function lineage() {
  const graph = JSON.parse(readFileSync(fixture, 'utf8'));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const picked = PICK.map((id) => {
    const n = byId.get(id);
    if (!n) throw new Error(`fixture node missing: ${id}`);
    return n;
  });
  const keep = new Set(PICK);
  const edges = graph.edges.filter((e) => keep.has(e.from) && keep.has(e.to));

  const { default: ELK } = await import(fromPkg('packages/lineage-viewer', 'elkjs/lib/elk.bundled.js'));
  const elk = new ELK();
  const laid = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '44',
      'elk.spacing.nodeNode': '14',
      'elk.layered.spacing.edgeNodeBetweenLayers': '14',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.crossingMinimization.semiInteractive': 'false',
      'elk.padding': '[top=8,left=8,bottom=8,right=8]',
    },
    children: picked.map((n) => ({
      id: n.id,
      width: Math.ceil(n.name.length * CHAR_W + 30),
      height: NODE_H,
    })),
    edges: edges.map((e) => ({ id: e.id, sources: [e.from], targets: [e.to] })),
  });

  const nodes = laid.children.map((c) => {
    const n = byId.get(c.id);
    return {
      id: c.id,
      name: n.name,
      schema: n.schema,
      type: n.type,
      x: r1(c.x),
      y: r1(c.y),
      w: r1(c.width),
      h: r1(c.height),
      selected: c.id === SELECTED,
    };
  });
  const kindOf = new Map(edges.map((e) => [e.id, e.kind]));
  const outEdges = laid.edges.map((e) => {
    const s = e.sections[0];
    const pts = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint];
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${r1(p.x)} ${r1(p.y)}`).join(' ');
    return { id: e.id, kind: kindOf.get(e.id), d, length: polylineLength(pts), active: ACTIVE.has(e.id) };
  });

  const meta = graph.meta;
  const label = (id) => {
    const n = byId.get(id);
    return `${n.schema}.${n.name}`;
  };
  const sel = byId.get(SELECTED);
  const detail = {
    name: sel.name,
    schema: sel.schema,
    type: sel.type,
    reads: graph.edges.filter((e) => e.kind === 'reads' && e.to === SELECTED).map((e) => label(e.from)),
    writes: graph.edges.filter((e) => e.kind === 'writes' && e.from === SELECTED).map((e) => label(e.to)),
    calledBy: graph.edges.filter((e) => e.kind === 'calls' && e.to === SELECTED).map((e) => label(e.from)),
    rules: graph.rules.filter((r) => r.nodeId === SELECTED).map((r) => ({ kind: r.kind, sql: r.sql })),
  };
  return {
    detail,
    width: Math.ceil(laid.width),
    height: Math.ceil(laid.height),
    nodes,
    edges: outEdges,
    // Counts of the whole sample scan (fixture), for the proof figures.
    scan: {
      tables: meta.objectCounts.tables,
      views: meta.objectCounts.views,
      procedures: meta.objectCounts.procedures,
      functions: meta.objectCounts.functions,
      edges: graph.edges.length,
      rules: graph.rules.length,
    },
  };
}

// ---------------------------------------------------------------- Charts (ECharts SSR)

const DS = '00000000-0000-4000-8000-000000000001';
const MONTHS = ['2026-04-01', '2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'];

/** Sample data (labelled "sample data" wherever it is shown). */
const viewersResult = {
  columns: [
    { key: 'month', label: 'Month', role: 'dimension', type: 'date' },
    { key: 'clinics', label: 'Clinics', role: 'measure', type: 'measure' },
    { key: 'schools', label: 'Schools', role: 'measure', type: 'measure' },
  ],
  rows: MONTHS.map((m, i) => [m, [410, 460, 520, 560, 640, 700, 790, 860][i], [220, 240, 300, 310, 380, 430, 450, 520][i]]),
  rowCount: MONTHS.length,
  truncated: false,
  cache: 'miss',
  durationMs: 12,
};

const regionResult = {
  columns: [
    { key: 'region', label: 'Region', role: 'dimension', type: 'string' },
    { key: 'orders', label: 'Orders', role: 'measure', type: 'measure' },
  ],
  rows: [
    ['West', 1240],
    ['South', 980],
    ['North', 760],
    ['East', 540],
  ],
  rowCount: 4,
  truncated: false,
  cache: 'miss',
  durationMs: 9,
};

const NUM = { style: 'number', currency: 'INR', notation: 'indian', compact: true, decimals: 0 };

const lineSpec = {
  type: 'area',
  viz: { showLegend: false, stacked: false, horizontal: false, valueFormat: NUM },
  query: {
    datasetId: DS,
    dimensions: [{ field: 'month', grain: 'month' }],
    measures: [{ field: 'clinics', agg: 'sum' }, { field: 'schools', agg: 'sum' }],
    filters: [],
    sort: [],
    limit: 500,
  },
};

const barSpec = {
  type: 'bar',
  viz: { showLegend: false, stacked: false, horizontal: true, valueFormat: NUM },
  query: {
    datasetId: DS,
    dimensions: [{ field: 'region' }],
    measures: [{ field: 'orders', agg: 'sum' }],
    filters: [],
    sort: [],
    limit: 500,
  },
};

/** `var(--x, fallback)` -> `var(--x)`: the page always defines the tokens; keeps literals out of the SVG. */
function stripFallbacks(value) {
  if (typeof value === 'string') return value.replace(/var\((--[\w-]+)\s*,[^)]*\)+/g, 'var($1)');
  if (Array.isArray(value)) return value.map(stripFallbacks);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripFallbacks(v)]));
  }
  return value;
}

/** Removes ECharts' hover stylesheet, empty defs and every literal colour left by ECharts defaults. */
function sanitizeSvg(svg) {
  return svg
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/ class="zr\d+-cls-\d+"/g, '')
    .replace(/ ecmeta_[a-z_]+="[^"]*"/g, '')
    .replace(/ pointer-events="visible"/g, '')
    .replace(/fill="#[0-9a-fA-F]{3,8}"/g, 'fill="var(--card)"')
    .replace(/stroke="#[0-9a-fA-F]{3,8}"/g, 'stroke="var(--border)"')
    .replace(/(fill|stroke)="rgba?\([^"]*\)"/g, '$1="var(--border)"')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .trim();
}

async function charts() {
  const echarts = await import(fromPkg('packages/charts', 'echarts'));
  const { buildAreaOption, buildBarOption } = await import(pathToFileURL(join(root, 'packages/charts/src/options.ts')).href);
  const { defaultTheme } = await import(pathToFileURL(join(root, 'packages/charts/src/theme.ts')).href);
  const theme = stripFallbacks(defaultTheme);

  const render = (option, width, height, label) => {
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height });
    chart.setOption({
      ...option,
      animation: false,
      tooltip: { show: false },
      aria: { enabled: true, label: { description: label } },
    });
    const svg = chart.renderToSVGString();
    chart.dispose();
    return sanitizeSvg(svg);
  };

  const area = buildAreaOption(lineSpec, viewersResult, theme);
  // Smooth lines read better at hero size; series colours stay the palette slots 1 and 3.
  area.series = area.series.map((s, i) => ({
    ...s,
    smooth: 0.3,
    showSymbol: false,
    lineStyle: { width: 2 },
    color: i === 0 ? 'var(--chart-1)' : 'var(--chart-3)',
    areaStyle: { opacity: i === 0 ? 0.16 : 0.1 },
  }));
  area.grid = { left: 4, right: 12, top: 12, bottom: 4, containLabel: true };

  const bar = buildBarOption(barSpec, regionResult, theme);
  bar.series = bar.series.map((s) => ({ ...s, barMaxWidth: 14, itemStyle: { borderRadius: [0, 2, 2, 0] } }));
  bar.grid = { left: 4, right: 16, top: 4, bottom: 4, containLabel: true };
  bar.xAxis = { ...bar.xAxis, splitNumber: 3 };

  return {
    viewers: {
      svg: render(area, 440, 190, 'Area chart, sample data: monthly active viewers for two customer groups, April to November 2026.'),
      width: 440,
      height: 190,
      series: viewersResult.columns.slice(1).map((c) => c.label),
      latest: viewersResult.rows.at(-1).slice(1).reduce((a, b) => a + b, 0),
      first: viewersResult.rows[0].slice(1).reduce((a, b) => a + b, 0),
    },
    regions: {
      svg: render(bar, 300, 150, 'Bar chart, sample data: orders by region.'),
      width: 300,
      height: 150,
      total: regionResult.rows.reduce((a, r) => a + r[1], 0),
      top: regionResult.rows[0][0],
    },
  };
}

// ---------------------------------------------------------------- Write

const data = { lineage: await lineage(), charts: await charts() };

for (const [name, c] of Object.entries(data.charts)) {
  if (/#[0-9a-fA-F]{3,8}\b|rgba?\(\d/.test(c.svg)) throw new Error(`literal colour left in ${name} chart SVG`);
}

const body = `/* GENERATED by apps/main-site/scripts/gen-hero-visuals.mjs. Do not edit; re-run the script. */
/* Sources: tools/lineage-cli/tests/fixtures/expected/lineage.json (ELK layout), @noesis/charts + ECharts SSR (sample data). */

export type LineageNodeType = 'table' | 'view' | 'procedure' | 'function' | 'external';
export type LineageEdgeKind = 'reads' | 'writes' | 'calls' | 'fk' | 'references';

export interface HeroLineage {
  width: number;
  height: number;
  nodes: { id: string; name: string; schema: string; type: LineageNodeType; x: number; y: number; w: number; h: number; selected: boolean }[];
  edges: { id: string; kind: LineageEdgeKind; d: string; length: number; active: boolean }[];
  scan: { tables: number; views: number; procedures: number; functions: number; edges: number; rules: number };
  detail: { name: string; schema: string; type: LineageNodeType; reads: string[]; writes: string[]; calledBy: string[]; rules: { kind: string; sql: string }[] };
}

export interface HeroChart {
  svg: string;
  width: number;
  height: number;
}

export const heroLineage: HeroLineage = ${JSON.stringify(data.lineage, null, 2)};

export const heroViewersChart: HeroChart & { series: string[]; latest: number; first: number } = ${JSON.stringify(data.charts.viewers, null, 2)};

export const heroRegionsChart: HeroChart & { total: number; top: string } = ${JSON.stringify(data.charts.regions, null, 2)};
`;

if (process.argv.includes('--check')) {
  const current = readFileSync(outFile, 'utf8');
  if (current !== body) {
    console.error('components/visuals/generated.ts is out of date; re-run gen-hero-visuals.mjs');
    process.exit(1);
  }
  console.log('generated.ts is up to date');
} else {
  writeFileSync(outFile, body);
  console.log(`wrote ${outFile} (${body.length} bytes)`);
}
