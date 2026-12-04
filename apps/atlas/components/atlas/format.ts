import type { AtlasMeta, AtlasSourceMeta, ProjectRow } from '@noesis/shared';

const COUNT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function formatCount(n: number): string {
  return COUNT.format(n);
}

export const INDIVIDUAL_PROMOTER = 'Individual promoter';

/** The API sends null for individuals and unknown types; the UI never guesses a name. */
export function promoterDisplay(row: Pick<ProjectRow, 'promoterName'> & { promoterType?: string | null }): string {
  if (row.promoterName !== null && row.promoterName.trim() !== '') return row.promoterName;
  const t = row.promoterType?.trim().toLowerCase() ?? null;
  return t === null || t === '' || t === 'individual' || t === 'unknown' ? INDIVIDUAL_PROMOTER : 'Not stated';
}

/** Footnote for projects without a micro-market; unmatched and ambiguous are separate counts from the API. */
export function unmatchedNote(u: { count: number; ambiguous: number }): string | null {
  const total = u.count + u.ambiguous;
  if (total <= 0) return null;
  const base = `${formatCount(total)} projects not assigned to a micro-market`;
  return u.ambiguous > 0 ? `${base} (${formatCount(u.ambiguous)} matched more than one)` : base;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const name = names[Number(m) - 1];
  return name ? `${name} ${y}` : month;
}

export function dateLabel(d: string | null): string {
  if (!d) return 'Not stated';
  const [y, m, day] = d.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const name = names[Number(m) - 1];
  return name ? `${Number(day)} ${name} ${y}` : d;
}

/** Merges sources from several responses, keeping one entry per slug and the oldest as-of. */
export function mergeSources(...metas: (AtlasMeta | null | undefined)[]): AtlasSourceMeta[] {
  const bySlug = new Map<string, AtlasSourceMeta>();
  for (const meta of metas) {
    if (!meta) continue;
    for (const s of meta.sources) {
      const prev = bySlug.get(s.slug);
      if (!prev) {
        bySlug.set(s.slug, s);
      } else if (prev.asOf !== null && (s.asOf === null || s.asOf < prev.asOf)) {
        bySlug.set(s.slug, { ...prev, asOf: s.asOf });
      }
    }
  }
  return [...bySlug.values()];
}

/** "Source: A (as of 2026-12-01); B (as of not yet ingested)". */
export function sourceText(sources: readonly AtlasSourceMeta[]): string {
  if (sources.length === 0) return 'Source: not available';
  return `Source: ${sources.map((s) => `${s.name} (as of ${s.asOf ?? 'not yet loaded'})`).join('; ')}`;
}

export function attributionText(sources: readonly AtlasSourceMeta[]): string {
  return sources.map((s) => s.attribution).join(' | ');
}

/** Oldest as-of across sources, for single-line footers. */
export function asOfText(sources: readonly AtlasSourceMeta[]): string {
  const dates = sources.map((s) => s.asOf).filter((d): d is string => d !== null).sort();
  return dates[0] ?? 'not yet loaded';
}

/** Footer lines for PNG exports: title, source with as-of, attribution, filters. */
export function footerLines(
  title: string,
  sources: readonly AtlasSourceMeta[],
  filters: { from: string; to: string; statuses?: string[] | undefined },
  extraAttribution: string[] = [],
): string[] {
  const statuses = filters.statuses && filters.statuses.length > 0 ? filters.statuses.join(' / ') : 'all statuses';
  return [
    title,
    `${sourceText(sources)}. As of ${asOfText(sources)}.`,
    `Attribution: ${[attributionText(sources), ...extraAttribution].filter(Boolean).join(' | ')}`,
    `Filters: ${filters.from} to ${filters.to}; ${statuses}. Counts of registered projects, not sales.`,
  ];
}
