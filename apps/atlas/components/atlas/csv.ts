import type { AtlasFilters, AtlasSourceMeta, MicromarketFeatureProperties, MicromarketSummaryRow, ProjectRow, TrendsResponse } from '@noesis/shared';
import { asOfText, attributionText, promoterDisplay, sourceText } from './format';
import { BOUNDARY_ATTRIBUTION, COMPLETION_COPY, METRICS, metricOfRow } from './metrics';

/** Neutralises spreadsheet formulas in text cells and quotes anything that needs it. */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function row(cells: (string | number | null | undefined)[]): string {
  return cells.map(csvCell).join(',');
}

function oneLine(s: string): string {
  return s.replace(/[\r\n]+/g, ' ');
}

export function filtersText(f: AtlasFilters): string {
  const statuses = f.statuses && f.statuses.length > 0 ? f.statuses.join(' / ') : 'all';
  return `from ${f.from} to ${f.to}; statuses: ${statuses}`;
}

/** Leading comment lines: source, attribution, as-of and filters. Every export starts with these. */
export function csvPreamble(sources: readonly AtlasSourceMeta[], filters: AtlasFilters, note?: string): string[] {
  const lines = [
    `# ${oneLine(sourceText(sources))}`,
    `# Attribution: ${oneLine(attributionText(sources))} | ${BOUNDARY_ATTRIBUTION}`,
    `# As of: ${asOfText(sources)}`,
    `# Filters: ${oneLine(filtersText(filters))}`,
    '# Open-source urban, construction and transit features from OpenStreetMap (ODbL 1.0). Not a measure of sales or transactions.',
  ];
  if (note) lines.push(`# ${oneLine(note)}`);
  return lines;
}

export interface ExportContext {
  sources: readonly AtlasSourceMeta[];
  filters: AtlasFilters;
}

export function summaryCsv(
  ctx: ExportContext,
  names: ReadonlyMap<string, Pick<MicromarketFeatureProperties, 'name' | 'district'>>,
  rows: readonly MicromarketSummaryRow[],
): string {
  const out = csvPreamble(ctx.sources, ctx.filters, 'Total features counts OpenStreetMap features matching the selected categories.');
  out.push(
    row([
      'micro_market',
      'district',
      ...METRICS.map((m) => m.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')),
      'features_with_tagged_flats',
    ]),
  );
  for (const r of rows) {
    const n = names.get(r.micromarketId);
    out.push(
      row([n?.name ?? r.micromarketId, n?.district ?? '', ...METRICS.map((m) => metricOfRow(r, m.key)), r.unitsKnownProjects]),
    );
  }
  return `${out.join('\r\n')}\r\n`;
}

export function trendsCsv(ctx: ExportContext, names: ReadonlyMap<string, string>, trends: TrendsResponse): string {
  const out = csvPreamble(ctx.sources, ctx.filters, COMPLETION_COPY);
  out.push(row(['micro_market', 'month', 'mapped_features', 'tagged_flats', 'features_with_tagged_flats', 'dated_starts']));
  for (const s of trends.series) {
    const name = names.get(s.micromarketId) ?? s.micromarketId;
    for (const p of s.points) {
      out.push(row([name, p.month, p.projectsRegistered, p.unitsLaunched, p.unitsKnownProjects, p.completionsDue]));
    }
  }
  return `${out.join('\r\n')}\r\n`;
}

export function projectsCsv(ctx: ExportContext, microMarketName: string, rows: readonly ProjectRow[]): string {
  const out = csvPreamble(ctx.sources, ctx.filters, `Micro-market: ${microMarketName}. ${COMPLETION_COPY}`);
  out.push(row(['osm_ref', 'feature', 'operator', 'category', 'mapped_date', 'start_date']));
  for (const r of rows) {
    out.push(row([r.externalRef, r.name, promoterDisplay(r), r.status, r.registrationDate, r.possessionDate]));
  }
  return `${out.join('\r\n')}\r\n`;
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
