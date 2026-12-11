import { timingSafeEqual } from 'node:crypto';
import { createServiceSupabase } from '@noesis/db/service';
import { BUCKET, sweepAllOrphans } from './orphans';
import { sha256Hex } from './generators';

const BATCH = 200;
/** Per-run caps; the cron has maxDuration 30s, so stop starting work well before that. */
const MAX_ORPHANS_PER_RUN = 2000;
const SWEEP_WALL_CLOCK_MS = 15_000;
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

  const orphanObjects = await sweepAllOrphans(
    service,
    { remaining: MAX_ORPHANS_PER_RUN, deadline: Date.now() + SWEEP_WALL_CLOCK_MS },
    now,
  );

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
