import { timingSafeEqual } from 'node:crypto';
import { createServiceSupabase } from '@noesis/db/service';
import { BUCKET } from './reports';
import { sha256Hex } from './generators';

const BATCH = 200;
const MAX_OWNER_FOLDERS = 500;
const MAX_ORPHANS_PER_RUN = 500;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Fails closed: an unset CRON_SECRET never authorises anything. */
export function isCronAuthorized(request: Request, secret = process.env.CRON_SECRET): boolean {
  if (!secret) return false;
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return false;
  const a = Buffer.from(sha256Hex(header.slice(7)), 'hex');
  const b = Buffer.from(sha256Hex(secret), 'hex');
  return timingSafeEqual(a, b);
}

export interface CleanupCounts {
  pendingReports: number;
  orphanObjects: number;
  events: number;
  deviceCodes: number;
}

type Service = ReturnType<typeof createServiceSupabase>;

const REPORT_FILE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/;

/**
 * Removes objects under reports/ older than 3h (the upload URL lives 2h) that have no row,
 * e.g. uploads whose row was deleted or whose reserve call failed after a signed URL was issued.
 */
async function sweepOrphans(service: Service, now: number): Promise<number> {
  const store = service.storage.from(BUCKET);
  const cutoff = now - 3 * HOUR;
  const { data: folders } = await store.list('reports', { limit: MAX_OWNER_FOLDERS });
  if (!folders) return 0;

  let removedTotal = 0;
  for (const folder of folders) {
    if (removedTotal >= MAX_ORPHANS_PER_RUN) break;
    const { data: files } = await store.list(`reports/${folder.name}`, { limit: 1000 });
    if (!files) continue;
    const old = files.flatMap((f) => {
      const m = REPORT_FILE.exec(f.name);
      const created = f.created_at ? new Date(f.created_at).getTime() : NaN;
      return m?.[1] && Number.isFinite(created) && created < cutoff ? [{ id: m[1], name: f.name }] : [];
    });
    if (old.length === 0) continue;
    const { data: rows, error } = await service
      .from('noesis_lineage_reports')
      .select('id')
      .in(
        'id',
        old.map((o) => o.id),
      );
    if (error || !rows) continue;
    const known = new Set(rows.map((r) => r.id));
    const orphans = old.filter((o) => !known.has(o.id));
    if (orphans.length === 0) continue;
    const removed = await store.remove(orphans.map((o) => `reports/${folder.name}/${o.name}`));
    if (!removed.error) removedTotal += orphans.length;
  }
  return removedTotal;
}

/**
 * Daily: pending reports > 24h (object first, then row), orphan objects, report events > 7d,
 * device codes expired > 1d.
 */
export async function runCleanup(now = Date.now()): Promise<CleanupCounts> {
  const service = createServiceSupabase();
  const dayAgo = new Date(now - DAY).toISOString();

  let pendingReports = 0;
  const { data: stale } = await service
    .from('noesis_lineage_reports')
    .select('id, storage_path')
    .eq('status', 'pending')
    .lt('created_at', dayAgo)
    .limit(BATCH);
  if (stale && stale.length > 0) {
    const removed = await service.storage.from(BUCKET).remove(stale.map((r) => r.storage_path));
    if (!removed.error) {
      const { error } = await service
        .from('noesis_lineage_reports')
        .delete()
        .in(
          'id',
          stale.map((r) => r.id),
        )
        .eq('status', 'pending');
      if (!error) pendingReports = stale.length;
    }
  }

  const orphanObjects = await sweepOrphans(service, now);

  let events = 0;
  const { data: oldEvents } = await service
    .from('noesis_lineage_report_events')
    .select('id')
    .lt('created_at', new Date(now - 7 * DAY).toISOString())
    .limit(1000);
  if (oldEvents && oldEvents.length > 0) {
    const { error } = await service
      .from('noesis_lineage_report_events')
      .delete()
      .in(
        'id',
        oldEvents.map((e) => e.id),
      );
    if (!error) events = oldEvents.length;
  }

  let deviceCodes = 0;
  const { data: codes } = await service
    .from('noesis_cli_device_codes')
    .select('id')
    .lt('expires_at', dayAgo)
    .limit(BATCH);
  if (codes && codes.length > 0) {
    const { error } = await service
      .from('noesis_cli_device_codes')
      .delete()
      .in(
        'id',
        codes.map((c) => c.id),
      );
    if (!error) deviceCodes = codes.length;
  }

  return { pendingReports, orphanObjects, events, deviceCodes };
}
