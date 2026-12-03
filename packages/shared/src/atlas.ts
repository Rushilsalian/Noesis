import { z } from 'zod';
import { Uuid } from './common';

/**
 * Noesis Atlas contracts (docs/specs/atlas.md §5).
 * No schema here carries a price, rate or transaction-value field: Atlas has no licensed
 * source for them. All objects are strict so such fields are rejected, not silently dropped.
 */

/** Calendar month, `YYYY-MM`. */
export const IsoMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM');
export type IsoMonth = z.infer<typeof IsoMonth>;

/** Calendar date, `YYYY-MM-DD`. */
export const AtlasDate = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Expected YYYY-MM-DD');
export type AtlasDate = z.infer<typeof AtlasDate>;

/**
 * Project status as published by the source. The set of values is owned by the ingestion
 * module, so the contract bounds the string instead of enumerating it.
 */
export const ProjectStatus = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 _\-/().]*$/, 'Invalid status');
export type ProjectStatus = z.infer<typeof ProjectStatus>;

export const ATLAS_MAX_RANGE_MONTHS = 120;
export const ATLAS_MAX_COMPARE = 4;
export const ATLAS_DEFAULT_RANGE_MONTHS = 24;
export const ATLAS_PROJECTS_PAGE_MAX = 50;

/** Months since year 0 for an IsoMonth (assumes a valid IsoMonth). */
export function monthIndex(m: string): number {
  const [y, mo] = m.split('-');
  return Number(y) * 12 + Number(mo) - 1;
}

/** Inclusive number of months from `from` to `to`. */
export function monthSpan(from: string, to: string): number {
  return monthIndex(to) - monthIndex(from) + 1;
}

/** Default filter window: the last 24 calendar months ending at `now` (UTC). */
export function defaultAtlasRange(now: Date = new Date()): { from: IsoMonth; to: IsoMonth } {
  const end = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const start = end - (ATLAS_DEFAULT_RANGE_MONTHS - 1);
  const fmt = (i: number): string => `${String(Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`;
  return { from: fmt(start), to: fmt(end) };
}

export const AtlasQuery = z.strictObject({ workspaceId: Uuid });
export type AtlasQuery = z.infer<typeof AtlasQuery>;

const FiltersShape = {
  statuses: z.array(ProjectStatus).max(20).optional(),
  from: IsoMonth,
  to: IsoMonth,
};

function checkRange(v: { from: string; to: string }, ctx: z.RefinementCtx): void {
  const span = monthSpan(v.from, v.to);
  if (span < 1) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: '`to` must not be before `from`' });
  } else if (span > ATLAS_MAX_RANGE_MONTHS) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: `Range must not exceed ${ATLAS_MAX_RANGE_MONTHS} months` });
  }
}

export const AtlasFilters = z.strictObject(FiltersShape).superRefine(checkRange);
export type AtlasFilters = z.infer<typeof AtlasFilters>;

/** Workspace id plus filters, for the summary route. */
export const SummaryRequest = z.strictObject({ workspaceId: Uuid, ...FiltersShape }).superRefine(checkRange);
export type SummaryRequest = z.infer<typeof SummaryRequest>;

/** Attribution block present on every Atlas response. `asOf` is the source's last ingest date. */
export const AtlasSourceMeta = z.strictObject({
  slug: z.string().min(1).max(32),
  name: z.string().min(1).max(200),
  attribution: z.string().min(1).max(500),
  asOf: AtlasDate.nullable(),
});
export type AtlasSourceMeta = z.infer<typeof AtlasSourceMeta>;

export const AtlasMeta = z.strictObject({ sources: z.array(AtlasSourceMeta).max(10) });
export type AtlasMeta = z.infer<typeof AtlasMeta>;

// --- Micro-market shapes -------------------------------------------------------------------

const Position = z.array(z.number()).min(2).max(3);
const MultiPolygonCoordinates = z.array(z.array(z.array(Position)));

export const MicromarketFeatureProperties = z.strictObject({
  id: Uuid,
  slug: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  district: z.string().min(1).max(80),
});
export type MicromarketFeatureProperties = z.infer<typeof MicromarketFeatureProperties>;

export const MicromarketFeature = z.strictObject({
  type: z.literal('Feature'),
  geometry: z.strictObject({
    type: z.literal('MultiPolygon'),
    coordinates: MultiPolygonCoordinates,
  }),
  properties: MicromarketFeatureProperties,
});
export type MicromarketFeature = z.infer<typeof MicromarketFeature>;

export const MicromarketShapes = z.strictObject({
  type: z.literal('FeatureCollection'),
  features: z.array(MicromarketFeature),
  boundaryVersion: z.number().int().min(1),
  meta: AtlasMeta,
});
export type MicromarketShapes = z.infer<typeof MicromarketShapes>;

// --- Summary -------------------------------------------------------------------------------

const Count = z.number().int().min(0);

export const MicromarketSummaryRow = z.strictObject({
  micromarketId: Uuid,
  projectsTotal: Count,
  projectsRegistered: Count,
  unitsLaunched: Count,
  unitsKnownProjects: Count,
  completionsDue: Count,
});
export type MicromarketSummaryRow = z.infer<typeof MicromarketSummaryRow>;

export const MicromarketSummary = z.strictObject({
  rows: z.array(MicromarketSummaryRow),
  unmatched: z.strictObject({ count: Count, ambiguous: Count }),
  meta: AtlasMeta,
});
export type MicromarketSummary = z.infer<typeof MicromarketSummary>;

// --- Trends --------------------------------------------------------------------------------

export const TrendsRequest = z.strictObject({
  workspaceId: Uuid,
  micromarketIds: z.array(Uuid).min(1).max(ATLAS_MAX_COMPARE),
  filters: AtlasFilters,
});
export type TrendsRequest = z.infer<typeof TrendsRequest>;

export const TrendPoint = z.strictObject({
  month: IsoMonth,
  projectsRegistered: Count,
  unitsLaunched: Count,
  unitsKnownProjects: Count,
  completionsDue: Count,
});
export type TrendPoint = z.infer<typeof TrendPoint>;

export const TrendsResponse = z.strictObject({
  series: z
    .array(z.strictObject({ micromarketId: Uuid, points: z.array(TrendPoint).max(ATLAS_MAX_RANGE_MONTHS) }))
    .max(ATLAS_MAX_COMPARE),
  meta: AtlasMeta,
});
export type TrendsResponse = z.infer<typeof TrendsResponse>;

// --- Projects ------------------------------------------------------------------------------

export const ProjectRow = z.strictObject({
  externalRef: z.string().min(1).max(64),
  name: z.string().min(1).max(300),
  promoterType: z.string().min(1).max(60).nullable(),
  /** Null for individual or unknown promoters (never stored; UI shows "Individual promoter"). */
  promoterName: z.string().min(1).max(300).nullable(),
  status: ProjectStatus.nullable(),
  registrationDate: AtlasDate.nullable(),
  /** Current (revised) proposed completion date. */
  possessionDate: AtlasDate.nullable(),
  completionDateOriginal: AtlasDate.nullable(),
});
export type ProjectRow = z.infer<typeof ProjectRow>;

export const ProjectsPageQuery = z.strictObject({
  workspaceId: Uuid,
  ...FiltersShape,
  after: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(ATLAS_PROJECTS_PAGE_MAX).optional(),
}).superRefine(checkRange);
export type ProjectsPageQuery = z.infer<typeof ProjectsPageQuery>;

export const ProjectsPage = z.strictObject({
  rows: z.array(ProjectRow).max(ATLAS_PROJECTS_PAGE_MAX),
  /** Opaque keyset cursor for the next page; null on the last page. */
  cursor: z.string().min(1).max(200).nullable(),
  meta: AtlasMeta,
});
export type ProjectsPage = z.infer<typeof ProjectsPage>;

// --- City context (RBI HPI) ------------------------------------------------------------------

export const HpiSeries = z.strictObject({
  city: z.string().min(1).max(80),
  points: z.array(z.strictObject({ quarter: AtlasDate, value: z.number().finite() })),
  basePeriod: z.string().min(1).max(80),
  label: z.string().min(1).max(200),
  meta: AtlasMeta,
});
export type HpiSeries = z.infer<typeof HpiSeries>;
