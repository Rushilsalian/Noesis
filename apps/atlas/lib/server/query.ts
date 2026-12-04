import type { z } from 'zod';
import {
  AtlasQuery,
  ProjectsPageQuery,
  SummaryRequest,
  TrendsRequest,
  Uuid,
  defaultAtlasRange,
} from '@noesis/shared';

export type Details = { path: string; message: string }[];
export type Parsed<T> = { ok: true; value: T } | { ok: false; details: Details };

function issues(error: z.ZodError): Details {
  return error.issues.slice(0, 10).map((i) => ({ path: i.path.join('.') || 'query', message: i.message }));
}

/** Query string to a plain object. A repeated key becomes an array so strict schemas reject it. */
function rawQuery(url: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of new URL(url).searchParams) {
    const prev = out[k];
    out[k] = prev === undefined ? v : [...(Array.isArray(prev) ? prev : [prev]), v];
  }
  return out;
}

function csv(v: string | string[] | undefined): string[] | undefined {
  if (v === undefined || Array.isArray(v)) return undefined;
  const parts = v.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
  return parts.length > 0 ? parts : undefined;
}

/** Applies the default 24-month window when neither `from` nor `to` is given. */
function withRange(q: Record<string, string | string[]>): Record<string, string | string[]> {
  if (q.from !== undefined || q.to !== undefined) return q;
  return { ...q, ...defaultAtlasRange() };
}

function run<S extends z.ZodType>(schema: S, input: unknown): Parsed<z.infer<S>> {
  const r = schema.safeParse(input);
  return r.success ? { ok: true, value: r.data } : { ok: false, details: issues(r.error) };
}

export function parseWorkspaceQuery(url: string): Parsed<AtlasQuery> {
  return run(AtlasQuery, rawQuery(url));
}

export function parseSummaryQuery(url: string): Parsed<SummaryRequest> {
  const q = withRange(rawQuery(url));
  const { statuses, ...rest } = q;
  return run(SummaryRequest, { ...rest, statuses: csv(statuses) });
}

export function parseTrendsQuery(url: string): Parsed<TrendsRequest> {
  const q = withRange(rawQuery(url));
  const { workspaceId, ids, statuses, from, to, ...unknown } = q;
  // Unknown params are rejected rather than ignored.
  const extra = Object.keys(unknown);
  if (extra.length > 0) {
    return { ok: false, details: extra.map((k) => ({ path: k, message: 'Unknown query parameter' })) };
  }
  return run(TrendsRequest, {
    workspaceId,
    micromarketIds: csv(ids) ?? [],
    filters: { statuses: csv(statuses), from, to },
  });
}

export function parseProjectsQuery(url: string, id: string): Parsed<ProjectsPageQuery & { micromarketId: string }> {
  const idParsed = Uuid.safeParse(id);
  if (!idParsed.success) return { ok: false, details: [{ path: 'id', message: 'Invalid id' }] };
  const q = withRange(rawQuery(url));
  const { statuses, ...rest } = q;
  const r = run(ProjectsPageQuery, { ...rest, statuses: csv(statuses) });
  return r.ok ? { ok: true, value: { ...r.value, micromarketId: idParsed.data } } : r;
}
