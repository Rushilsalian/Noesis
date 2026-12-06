import {
  AtlasAlertsResponse,
  AtlasWatch,
  AtlasWatchesResponse,
  HpiSeries,
  MicromarketShapes,
  MicromarketSummary,
  ProjectsPage,
  TrendsResponse,
  type AtlasCity,
  type AtlasFilters,
  type AtlasWatchMetric,
  type ApiErrorCode,
} from '@noesis/shared';
import type { ZodType } from 'zod';

export class AtlasApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | 'network' | 'invalid_response' | null;
  constructor(status: number, code: AtlasApiError['code']) {
    super(`Atlas API error ${status}`);
    this.name = 'AtlasApiError';
    this.status = status;
    this.code = code;
  }
  /** 403 atlas_plan_required, or 404 for non-members (the API hides which). */
  get notEnabled(): boolean {
    return this.status === 404 || this.code === 'atlas_plan_required';
  }
  get unauthenticated(): boolean {
    return this.status === 401;
  }
}

const BASE = '/api/v1/atlas';

function filterParams(p: URLSearchParams, f: AtlasFilters): void {
  p.set('from', f.from);
  p.set('to', f.to);
  if (f.statuses && f.statuses.length > 0) p.set('statuses', f.statuses.join(','));
}

export function shapesUrl(workspaceId: string, city: AtlasCity = 'MMR'): string {
  const p = new URLSearchParams({ workspaceId });
  if (city !== 'MMR') p.set('city', city);
  return `${BASE}/micromarkets?${p}`;
}

export function summaryUrl(workspaceId: string, f: AtlasFilters, city: AtlasCity = 'MMR'): string {
  const p = new URLSearchParams({ workspaceId });
  if (city !== 'MMR') p.set('city', city);
  filterParams(p, f);
  return `${BASE}/micromarkets/summary?${p}`;
}

export function trendsUrl(workspaceId: string, ids: readonly string[], f: AtlasFilters): string {
  const p = new URLSearchParams({ workspaceId, ids: ids.join(',') });
  filterParams(p, f);
  return `${BASE}/trends?${p}`;
}

export function projectsUrl(workspaceId: string, id: string, f: AtlasFilters, after?: string): string {
  const p = new URLSearchParams({ workspaceId });
  filterParams(p, f);
  if (after) p.set('after', after);
  return `${BASE}/micromarkets/${encodeURIComponent(id)}/projects?${p}`;
}

export function hpiUrl(workspaceId: string, city: AtlasCity = 'MMR'): string {
  const p = new URLSearchParams({ workspaceId });
  if (city !== 'MMR') p.set('city', city);
  return `${BASE}/context/hpi?${p}`;
}

async function getJson<T>(url: string, schema: ZodType<T>, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: 'same-origin', ...(signal ? { signal } : {}) });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new AtlasApiError(0, 'network');
  }
  if (!res.ok) {
    let code: AtlasApiError['code'] = null;
    try {
      const body = (await res.json()) as { error?: { code?: ApiErrorCode } };
      code = body.error?.code ?? null;
    } catch {
      /* non-JSON error body */
    }
    throw new AtlasApiError(res.status, code);
  }
  const parsed = schema.safeParse(await res.json());
  if (!parsed.success) throw new AtlasApiError(res.status, 'invalid_response');
  return parsed.data;
}

export const fetchShapes = (ws: string, city: AtlasCity = 'MMR', signal?: AbortSignal) =>
  getJson(shapesUrl(ws, city), MicromarketShapes, signal);
export const fetchSummary = (ws: string, f: AtlasFilters, city: AtlasCity = 'MMR', signal?: AbortSignal) =>
  getJson(summaryUrl(ws, f, city), MicromarketSummary, signal);
export const fetchTrends = (ws: string, ids: readonly string[], f: AtlasFilters, signal?: AbortSignal) =>
  getJson(trendsUrl(ws, ids, f), TrendsResponse, signal);
export const fetchProjects = (ws: string, id: string, f: AtlasFilters, after?: string, signal?: AbortSignal) =>
  getJson(projectsUrl(ws, id, f, after), ProjectsPage, signal);
export const fetchHpi = (ws: string, city: AtlasCity = 'MMR', signal?: AbortSignal) =>
  getJson(hpiUrl(ws, city), HpiSeries, signal);

export const fetchWatches = (ws: string, signal?: AbortSignal) =>
  getJson(`${BASE}/watches?${new URLSearchParams({ workspaceId: ws })}`, AtlasWatchesResponse, signal);

export async function createWatch(args: {
  workspaceId: string;
  micromarketId: string;
  city: AtlasCity;
  metric?: AtlasWatchMetric;
  minDelta?: number;
}): Promise<AtlasWatch> {
  const res = await fetch(`${BASE}/watches`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new AtlasApiError(res.status, null);
  const parsed = AtlasWatch.safeParse(((await res.json()) as { watch?: unknown }).watch);
  if (!parsed.success) throw new AtlasApiError(res.status, 'invalid_response');
  return parsed.data;
}

export async function deleteWatch(workspaceId: string, watchId: string): Promise<void> {
  const res = await fetch(`${BASE}/watches?${new URLSearchParams({ workspaceId, id: watchId })}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!res.ok) throw new AtlasApiError(res.status, null);
}

export const fetchAlerts = (ws: string, signal?: AbortSignal) =>
  getJson(`${BASE}/alerts?${new URLSearchParams({ workspaceId: ws })}`, AtlasAlertsResponse, signal);

export async function markAlertsRead(workspaceId: string, alertId?: string): Promise<void> {
  const res = await fetch(`${BASE}/alerts`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ workspaceId, ...(alertId ? { alertId } : {}) }),
  });
  if (!res.ok) throw new AtlasApiError(res.status, null);
}

export function describeError(e: unknown): string {
  if (e instanceof AtlasApiError) {
    if (e.unauthenticated) return 'Your session has ended. Sign in again to continue.';
    if (e.status === 429) return 'Too many requests. Wait a moment and try again.';
    if (e.code === 'network') return 'The network request failed. Check your connection and try again.';
  }
  return 'This could not be loaded. Try again.';
}
