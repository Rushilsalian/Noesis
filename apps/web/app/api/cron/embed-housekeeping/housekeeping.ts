import { createServiceSupabase } from '@noesis/db/service';
import { loadKeyring, needsRotation, rotateSecret } from '@noesis/query-engine/secrets';

const PURGE_BATCH = 5000;
/** Stop starting purge batches after this long; the route has maxDuration 60s. */
const PURGE_BUDGET_MS = 20_000;
const MAX_PURGE_BATCHES = 50;
const ROLLUP_KEEP_DAYS = 7;
const ROLLUP_MAX_DAYS = 3;
const ROTATE_PAGE_ROWS = 200;
const ROTATE_MAX_PAGES = 10;
const ROTATE_BUDGET_MS = 20_000;
const ROTATE_CHUNK = 25;

export type HousekeepingStep = 'cachePurge' | 'rateLimitPurge' | 'logRollup' | 'rotation';

export interface HousekeepingResult {
  cachePurged: number;
  rateLimitsPurged: number;
  logRolledUp: number;
  secretsRotated: number;
  /** Rows that needed rotation but could not be updated (lost the race, or failed to decrypt). */
  secretsSkipped: number;
  /** Exact number of datasource secrets still encrypted under an older key version. */
  secretsRemaining: number;
  rotationEnabled: boolean;
  failed: HousekeepingStep[];
}

type Service = ReturnType<typeof createServiceSupabase>;

async function purgeCache(service: Service, now: () => number): Promise<number> {
  const started = now();
  let total = 0;
  for (let i = 0; i < MAX_PURGE_BATCHES && now() - started < PURGE_BUDGET_MS; i += 1) {
    const { data, error } = await service.rpc('noesis_purge_query_cache', { p_limit: PURGE_BATCH });
    if (error) throw new Error('purge_failed');
    const n = typeof data === 'number' ? data : 0;
    total += n;
    if (n < PURGE_BATCH) break;
  }
  return total;
}

/** Rows per batch and batches per call used by `noesis_purge_rate_limits` (its defaults). */
const RL_PURGE_LIMIT = 20_000;
const RL_PURGE_BATCHES = 10;
const RL_PURGE_MAX_CALLS = 5;
const RL_PURGE_BUDGET_MS = 20_000;

/**
 * Calls the purge with its defaults and repeats while it reports a full run (count equals
 * limit x batches, so more expired rows may remain), at most 5 calls and within a time budget.
 */
export async function purgeRateLimits(service: Service, now: () => number): Promise<number> {
  const started = now();
  let total = 0;
  for (let i = 0; i < RL_PURGE_MAX_CALLS && now() - started < RL_PURGE_BUDGET_MS; i += 1) {
    const { data, error } = await service.rpc('noesis_purge_rate_limits');
    if (error) throw new Error('rate_limit_purge_failed');
    const n = typeof data === 'number' ? data : 0;
    total += n;
    if (n < RL_PURGE_LIMIT * RL_PURGE_BATCHES) break;
  }
  return total;
}

async function rollupLog(service: Service): Promise<number> {
  const { data, error } = await service.rpc('noesis_rollup_query_log', {
    p_keep_days: ROLLUP_KEEP_DAYS,
    p_max_days: ROLLUP_MAX_DAYS,
  });
  if (error) throw new Error('rollup_failed');
  return typeof data === 'number' ? data : 0;
}

/**
 * Re-encrypts rows under the current key. Only runs while the previous key is configured.
 * Rows are scanned in id order, a page at a time, so rows that cannot be decrypted (and stay
 * below the current version forever) cannot starve the ones behind them. `remaining` is the
 * exact number of rows still below the current key version after this run.
 */
async function rotateSecrets(
  service: Service,
  now: () => number,
): Promise<{ rotated: number; skipped: number; remaining: number }> {
  const keyring = loadKeyring();
  const started = now();
  let rotated = 0;
  let skipped = 0;
  let cursor: string | null = null;

  const rotateOne = async (row: { id: string; workspace_id: string; secret_ciphertext: string }): Promise<void> => {
    let next: ReturnType<typeof rotateSecret>;
    try {
      next = rotateSecret(
        row.secret_ciphertext,
        { datasourceId: row.id, workspaceId: row.workspace_id },
        keyring,
      );
    } catch {
      skipped += 1;
      return;
    }
    if (!next) return;
    // Guarded on the old ciphertext: a concurrent PATCH that replaced the secret wins.
    const { data: updated, error: upErr } = await service
      .from('noesis_datasources')
      .update({ secret_ciphertext: next.ciphertext, secret_key_version: next.keyVersion })
      .eq('id', row.id)
      .eq('secret_ciphertext', row.secret_ciphertext)
      .select('id');
    if (!upErr && Array.isArray(updated) && updated.length > 0) rotated += 1;
    else skipped += 1;
  };

  for (let page = 0; page < ROTATE_MAX_PAGES && now() - started < ROTATE_BUDGET_MS; page += 1) {
    let query = service
      .from('noesis_datasources')
      .select('id, workspace_id, secret_ciphertext, secret_key_version')
      .lt('secret_key_version', keyring.current.version)
      .order('id', { ascending: true })
      .limit(ROTATE_PAGE_ROWS);
    if (cursor !== null) query = query.gt('id', cursor);
    const { data, error } = await query;
    if (error) throw new Error('rotation_select_failed');
    const batch = data ?? [];
    const rows = batch.filter(
      (r): r is typeof r & { secret_ciphertext: string } =>
        typeof r.secret_ciphertext === 'string' && needsRotation(r.secret_ciphertext, keyring),
    );
    for (let i = 0; i < rows.length; i += ROTATE_CHUNK) {
      await Promise.all(rows.slice(i, i + ROTATE_CHUNK).map(rotateOne));
    }
    const last = batch[batch.length - 1];
    if (batch.length < ROTATE_PAGE_ROWS || !last) break;
    cursor = last.id;
  }

  if (rotated > 0) {
    // Counts only.
    await service.from('noesis_audit_log').insert({
      action: 'datasource.rotate_secrets',
      target_type: 'datasource',
      metadata: { count: rotated, toVersion: keyring.current.version },
    });
  }

  const { count, error: countError } = await service
    .from('noesis_datasources')
    .select('id', { count: 'exact', head: true })
    .lt('secret_key_version', keyring.current.version);
  if (countError) throw new Error('rotation_count_failed');
  return { rotated, skipped, remaining: count ?? 0 };
}

export async function runHousekeeping(now: () => number = Date.now): Promise<HousekeepingResult> {
  const service = createServiceSupabase();
  const result: HousekeepingResult = {
    cachePurged: 0,
    rateLimitsPurged: 0,
    logRolledUp: 0,
    secretsRotated: 0,
    secretsSkipped: 0,
    secretsRemaining: 0,
    rotationEnabled: Boolean(process.env.NOESIS_ENCRYPTION_KEY_PREVIOUS?.trim()),
    failed: [],
  };
  try {
    result.cachePurged = await purgeCache(service, now);
  } catch {
    result.failed.push('cachePurge');
  }
  try {
    result.rateLimitsPurged = await purgeRateLimits(service, now);
  } catch {
    result.failed.push('rateLimitPurge');
  }
  try {
    result.logRolledUp = await rollupLog(service);
  } catch {
    result.failed.push('logRollup');
  }
  if (result.rotationEnabled) {
    try {
      const r = await rotateSecrets(service, now);
      result.secretsRotated = r.rotated;
      result.secretsSkipped = r.skipped;
      result.secretsRemaining = r.remaining;
    } catch {
      result.failed.push('rotation');
    }
  }
  return result;
}
