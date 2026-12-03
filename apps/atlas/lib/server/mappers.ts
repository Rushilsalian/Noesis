import type {
  AtlasMeta,
  HpiSeries,
  MicromarketShapes,
  MicromarketSummary,
  ProjectsPage,
  TrendsResponse,
} from '@noesis/shared';
import type { HpiRaw, ProjectPageRaw, ShapesRaw, SourceRaw, SummaryRaw, TrendRaw } from './atlas-rpc';

type Body<T> = Omit<T, 'meta'>;

export const ATLAS_CITY = 'MMR';
export const HPI_CITY = 'Mumbai';

/** Source slugs whose attribution each response carries (spec §5). */
export const SOURCES_DATA = ['maharera', 'osm'] as const;
export const SOURCES_SHAPES = ['osm'] as const;
export const SOURCES_HPI = ['rbi_hpi'] as const;

export function toMeta(rows: SourceRaw[], order: readonly string[]): AtlasMeta {
  const sources = order.flatMap((slug) => {
    const r = rows.find((s) => s.slug === slug);
    return r
      ? [{ slug: r.slug, name: r.name, attribution: r.attribution, asOf: r.last_ingested_at ? r.last_ingested_at.slice(0, 10) : null }]
      : [];
  });
  return { sources };
}

export function mapShapes(raw: ShapesRaw): Body<MicromarketShapes> {
  return {
    type: 'FeatureCollection',
    // The contract requires >= 1; the DB reports 0 when no boundaries are loaded yet.
    boundaryVersion: Math.max(1, raw.boundaryVersion),
    features: raw.features.map((f) => ({
      type: 'Feature' as const,
      geometry: f.geometry,
      properties: f.properties,
    })),
  };
}

export function mapSummary(rows: SummaryRaw[]): Body<MicromarketSummary> {
  const city = rows.find((r) => r.micromarket_id === null);
  return {
    rows: rows.flatMap((r) =>
      r.micromarket_id === null
        ? []
        : [
            {
              micromarketId: r.micromarket_id,
              projectsTotal: r.projects_total,
              projectsRegistered: r.projects_registered,
              unitsLaunched: r.units_launched,
              unitsKnownProjects: r.units_known_projects,
              completionsDue: r.completions_due,
            },
          ],
    ),
    unmatched: { count: city?.unmatched_count ?? 0, ambiguous: city?.ambiguous_count ?? 0 },
  };
}

export function mapTrends(rows: TrendRaw[], requestedIds: string[]): Body<TrendsResponse> {
  const byId = new Map<string, TrendRaw[]>();
  for (const r of rows) {
    const list = byId.get(r.micromarket_id) ?? [];
    list.push(r);
    byId.set(r.micromarket_id, list);
  }
  const ids = [...new Set(requestedIds)].filter((id) => byId.has(id));
  return {
    series: ids.map((id) => ({
      micromarketId: id,
      points: (byId.get(id) ?? []).map((r) => ({
        month: r.month.slice(0, 7),
        projectsRegistered: r.projects_registered,
        unitsLaunched: r.units_launched,
        unitsKnownProjects: r.units_known_projects,
        completionsDue: r.completions_due,
      })),
    })),
  };
}

/** `rows` holds up to `limit + 1` rows; the extra row only signals that another page exists. */
export function mapProjects(rows: ProjectPageRaw[], limit: number): Body<ProjectsPage> {
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    rows: page.map((r) => ({
      externalRef: r.external_ref,
      name: r.name,
      promoterType: r.promoter_type,
      promoterName: r.developer,
      status: r.status,
      registrationDate: r.registration_date,
      possessionDate: r.possession_date,
      completionDateOriginal: r.completion_date_original,
    })),
    cursor: rows.length > limit && last ? last.page_cursor : null,
  };
}

export function mapHpi(rows: HpiRaw[]): Body<HpiSeries> {
  const latest = rows[rows.length - 1];
  return {
    city: HPI_CITY,
    points: rows.map((r) => ({ quarter: r.quarter_start, value: r.index_value })),
    basePeriod: latest?.base_period ?? 'Not available',
    label: latest?.published_label ?? 'Not available',
  };
}

/** `YYYY-MM` -> first day of that month (the SQL functions truncate to months). */
export function monthStart(month: string): string {
  return `${month}-01`;
}
