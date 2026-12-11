import { createServiceSupabase } from '@noesis/db/service';

export const BUCKET = 'noesis-lineage';

type Service = ReturnType<typeof createServiceSupabase>;

const HOUR = 60 * 60 * 1000;
/** The signed upload URL lives 2h; anything younger than 3h may still be mid-upload. */
export const ORPHAN_MIN_AGE_MS = 3 * HOUR;
const FOLDER_PAGE = 100;
const FILE_PAGE = 1000;
const LOOKUP_CHUNK = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REPORT_FILE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/;

export interface SweepBudget {
  /** Objects still allowed to be removed in this run. */
  remaining: number;
  /** Epoch ms after which no new work starts. */
  deadline: number;
}

export function exhausted(b: SweepBudget): boolean {
  return b.remaining <= 0 || Date.now() >= b.deadline;
}

type ListEntry = { name: string; created_at?: string | null };

/** Pages a Storage list call with offset/limit until a short page. */
async function listAll(
  service: Service,
  prefix: string,
  pageSize: number,
  budget: SweepBudget,
): Promise<ListEntry[] | null> {
  const store = service.storage.from(BUCKET);
  const all: ListEntry[] = [];
  for (let offset = 0; ; offset += pageSize) {
    if (Date.now() >= budget.deadline) return all;
    const { data, error } = await store.list(prefix, { limit: pageSize, offset });
    if (error || !data) return error ? null : all;
    all.push(...data);
    if (data.length < pageSize) return all;
  }
}

/**
 * Safety rules: only `<uuid>.json` objects, with a parseable created_at older than 3h, and no
 * matching row (a failed row lookup never deletes anything). Returns objects removed.
 */
export async function sweepOwnerFolder(
  service: Service,
  ownerId: string,
  budget: SweepBudget,
  now = Date.now(),
): Promise<number> {
  if (!UUID.test(ownerId)) return 0;
  const files = await listAll(service, `reports/${ownerId}`, FILE_PAGE, budget);
  if (!files) return 0;
  const cutoff = now - ORPHAN_MIN_AGE_MS;
  const old = files.flatMap((f) => {
    const m = REPORT_FILE.exec(f.name);
    const created = f.created_at ? new Date(f.created_at).getTime() : NaN;
    return m?.[1] && Number.isFinite(created) && created < cutoff ? [{ id: m[1], name: f.name }] : [];
  });

  const store = service.storage.from(BUCKET);
  let removedTotal = 0;
  for (let i = 0; i < old.length && !exhausted(budget); i += LOOKUP_CHUNK) {
    const chunk = old.slice(i, i + LOOKUP_CHUNK);
    const { data: rows, error } = await service
      .from('noesis_lineage_reports')
      .select('id')
      .in(
        'id',
        chunk.map((c) => c.id),
      );
    if (error || !rows) continue;
    const known = new Set(rows.map((r) => r.id));
    const orphans = chunk.filter((c) => !known.has(c.id)).slice(0, budget.remaining);
    if (orphans.length === 0) continue;
    const removed = await store.remove(orphans.map((o) => `reports/${ownerId}/${o.name}`));
    if (!removed.error) {
      removedTotal += orphans.length;
      budget.remaining -= orphans.length;
    }
  }
  return removedTotal;
}

/**
 * Sweeps every owner folder under reports/ (paged). Owners with a create event in the last 48h
 * go first so the budget is spent where orphans are most likely.
 */
export async function sweepAllOrphans(
  service: Service,
  budget: SweepBudget,
  now = Date.now(),
): Promise<number> {
  const folders = await listAll(service, 'reports', FOLDER_PAGE, budget);
  if (!folders) return 0;
  const owners = folders.map((f) => f.name).filter((n) => UUID.test(n));

  const { data: recent } = await service
    .from('noesis_lineage_report_events')
    .select('owner_id')
    .gte('created_at', new Date(now - 48 * HOUR).toISOString())
    .limit(1000);
  const recentSet = new Set((recent ?? []).map((r) => r.owner_id));
  const ordered = [
    ...owners.filter((o) => recentSet.has(o)),
    ...owners.filter((o) => !recentSet.has(o)),
  ];

  let removed = 0;
  for (const owner of ordered) {
    if (exhausted(budget)) break;
    removed += await sweepOwnerFolder(service, owner, budget, now);
  }
  return removed;
}
