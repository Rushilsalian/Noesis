import { z } from 'zod';
import type { createServiceSupabase } from '@noesis/db/service';

/**
 * Typed wrappers over the Atlas SQL functions (docs/specs/atlas.md §3, migration
 * 20261203000300) and the few tables read directly. Calls go through the generated `Database`
 * types (packages/db); replies are still validated with Zod because RPC return types are loose
 * (jsonb, enum-like text) and the data crosses a trust boundary.
 */

/** The service-role Supabase client typed with the generated `Database`. Server-only. */
export type AtlasDb = ReturnType<typeof createServiceSupabase>;

type DbReply = PromiseLike<{ data: unknown; error: { code?: string } | null }>;

/** A database failure. Carries only the Postgres error code, never a message or values. */
export class AtlasDbError extends Error {
  readonly pgCode: string;
  constructor(pgCode: string) {
    super('atlas_db_error');
    this.pgCode = pgCode;
  }
}

async function call<T>(promise: DbReply, schema: z.ZodType<T>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw new AtlasDbError(error.code ?? 'unknown');
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new AtlasDbError('bad_shape');
  return parsed.data;
}

// --- noesis_atlas_access ------------------------------------------------------------------------

export type AtlasAccess = 'ok' | 'not_member' | 'no_plan';

export async function rpcAccess(db: AtlasDb, workspaceId: string, userId: string): Promise<AtlasAccess> {
  return call(
    db.rpc('noesis_atlas_access', { p_workspace_id: workspaceId, p_user_id: userId }),
    z.enum(['ok', 'not_member', 'no_plan']),
  );
}

// --- noesis_atlas_micromarket_shapes ------------------------------------------------------------

const ShapesRow = z.object({
  type: z.literal('FeatureCollection'),
  boundaryVersion: z.number().int().min(0),
  features: z.array(
    z.object({
      type: z.literal('Feature'),
      geometry: z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(z.array(z.array(z.number()).min(2).max(3)))) }),
      properties: z.object({ id: z.string(), slug: z.string(), name: z.string(), district: z.string() }),
    }),
  ),
});
export type ShapesRaw = z.infer<typeof ShapesRow>;

export function rpcShapes(db: AtlasDb, city: string): Promise<ShapesRaw> {
  return call(db.rpc('noesis_atlas_micromarket_shapes', { p_city: city }), ShapesRow);
}

// --- noesis_atlas_micromarket_summary -----------------------------------------------------------

const SummaryRow = z.object({
  micromarket_id: z.string().nullable(),
  projects_total: z.number(),
  projects_registered: z.number(),
  units_launched: z.number(),
  units_known_projects: z.number(),
  completions_due: z.number(),
  unmatched_count: z.number(),
  ambiguous_count: z.number(),
});
export type SummaryRaw = z.infer<typeof SummaryRow>;

export function rpcSummary(
  db: AtlasDb,
  args: { city: string; from: string; to: string; statuses: string[] | null },
): Promise<SummaryRaw[]> {
  return call(
    db.rpc('noesis_atlas_micromarket_summary', {
      p_city: args.city,
      p_from: args.from,
      p_to: args.to,
      ...(args.statuses ? { p_statuses: args.statuses } : {}),
    }),
    z.array(SummaryRow),
  );
}

// --- noesis_atlas_trends ------------------------------------------------------------------------

const TrendRow = z.object({
  micromarket_id: z.string(),
  month: z.string(),
  projects_registered: z.number(),
  units_launched: z.number(),
  units_known_projects: z.number(),
  completions_due: z.number(),
});
export type TrendRaw = z.infer<typeof TrendRow>;

export function rpcTrends(
  db: AtlasDb,
  args: { ids: string[]; from: string; to: string; statuses: string[] | null },
): Promise<TrendRaw[]> {
  return call(
    db.rpc('noesis_atlas_trends', {
      p_micromarket_ids: args.ids,
      p_from: args.from,
      p_to: args.to,
      ...(args.statuses ? { p_statuses: args.statuses } : {}),
    }),
    z.array(TrendRow),
  );
}

// --- noesis_atlas_projects_page -----------------------------------------------------------------

const ProjectPageRow = z.object({
  external_ref: z.string(),
  name: z.string(),
  promoter_type: z.string().nullable(),
  developer: z.string().nullable(),
  status: z.string().nullable(),
  registration_date: z.string().nullable(),
  completion_date_original: z.string().nullable(),
  possession_date: z.string().nullable(),
  page_cursor: z.string(),
});
export type ProjectPageRaw = z.infer<typeof ProjectPageRow>;

export function rpcProjectsPage(
  db: AtlasDb,
  args: { micromarketId: string; statuses: string[] | null; from: string | null; to: string | null; after: string | null; limit: number },
): Promise<ProjectPageRaw[]> {
  return call(
    db.rpc('noesis_atlas_projects_page', {
      p_micromarket_id: args.micromarketId,
      ...(args.statuses ? { p_statuses: args.statuses } : {}),
      ...(args.from ? { p_from: args.from } : {}),
      ...(args.to ? { p_to: args.to } : {}),
      ...(args.after ? { p_after: args.after } : {}),
      p_limit: args.limit,
    }),
    z.array(ProjectPageRow),
  );
}

// --- noesis_atlas_city_hpi (table read; no read function in the spec) --------------------------------

const HpiRow = z.object({
  city: z.string(),
  quarter_start: z.string(),
  index_value: z.coerce.number().finite(),
  base_period: z.string(),
  published_label: z.string(),
});
export type HpiRaw = z.infer<typeof HpiRow>;

/** Only rows whose source is currently approved (a paused or revoked source's data is not served). */
export function selectHpi(db: AtlasDb, city: string): Promise<HpiRaw[]> {
  return call(
    db
      .from('noesis_atlas_city_hpi')
      .select('city,quarter_start,index_value,base_period,published_label,noesis_atlas_sources!inner(status)')
      .eq('city', city)
      .eq('noesis_atlas_sources.status', 'approved')
      .order('quarter_start', { ascending: true }),
    z.array(HpiRow),
  );
}

// --- noesis_atlas_sources -----------------------------------------------------------------------

const SourceRow = z.object({
  slug: z.string(),
  name: z.string(),
  attribution: z.string(),
  last_ingested_at: z.string().nullable(),
});
export type SourceRaw = z.infer<typeof SourceRow>;

export function selectSources(db: AtlasDb, slugs: string[]): Promise<SourceRaw[]> {
  return call(
    db.from('noesis_atlas_sources').select('slug,name,attribution,last_ingested_at').in('slug', slugs),
    z.array(SourceRow),
  );
}
