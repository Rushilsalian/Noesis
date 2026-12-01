import { timingSafeEqual } from 'node:crypto';
import { createServiceSupabase } from '@noesis/db/service';
import { BUCKET } from './reports';
import { sha256Hex } from './generators';

const BATCH = 200;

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
  deviceCodes: number;
}

/** Deletes pending reports older than 24h (object first, then row) and device codes expired > 1d. */
export async function runCleanup(now = Date.now()): Promise<CleanupCounts> {
  const service = createServiceSupabase();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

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

  return { pendingReports, deviceCodes };
}
