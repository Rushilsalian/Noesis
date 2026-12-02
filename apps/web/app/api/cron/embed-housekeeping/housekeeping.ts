import { createServiceSupabase } from '@noesis/db/service';
import { loadKeyring, needsRotation, rotateSecret } from '@noesis/query-engine/secrets';

const PURGE_BATCH = 5000;
/** Stop starting purge batches after this long; the route has maxDuration 60s. */
const PURGE_BUDGET_MS = 20_000;
const MAX_PURGE_BATCHES = 50;
const ROLLUP_KEEP_DAYS = 7;
const ROLLUP_MAX_DAYS = 3;
const ROTATE_MAX_ROWS = 200;
const ROTATE_CHUNK = 25;

export type HousekeepingStep = 'cachePurge' | 'logRollup' | 'rotation';

export interface HousekeepingResult {
  cachePurged: number;
  logRolledUp: number;
  secretsRotated: number;
  /** Rows that needed rotation but could not be updated (lost the race, or failed to decrypt). */
  secretsSkipped: number;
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

async function rollupLog(service: Service): Promise<number> {
  const { data, error } = await service.rpc('noesis_rollup_query_log', {
    p_keep_days: ROLLUP_KEEP_DAYS,
    p_max_days: ROLLUP_MAX_DAYS,
  });
  if (error) throw new Error('rollup_failed');
  return typeof data === 'number' ? data : 0;
}

/** Re-encrypts <= 200 rows under the current key. Only runs while the previous key is configured. */
async function rotateSecrets(service: Service): Promise<{ rotated: number; skipped: number }> {
  const keyring = loadKeyring();
  const { data, error } = await service
    .from('noesis_datasources')
    .select('id, workspace_id, secret_ciphertext, secret_key_version')
    .lt('secret_key_version', keyring.current.version)
    .limit(ROTATE_MAX_ROWS);
  if (error) throw new Error('rotation_select_failed');
  const rows = (data ?? []).filter(
    (r): r is typeof r & { secret_ciphertext: string } =>
      typeof r.secret_ciphertext === 'string' && needsRotation(r.secret_ciphertext, keyring),
  );

  let rotated = 0;
  let skipped = 0;
  const rotateOne = async (row: (typeof rows)[number]): Promise<void> => {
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
  for (let i = 0; i < rows.length; i += ROTATE_CHUNK) {
    await Promise.all(rows.slice(i, i + ROTATE_CHUNK).map(rotateOne));
  }

  if (rotated > 0) {
    // Counts only.
    await service.from('noesis_audit_log').insert({
      action: 'datasource.rotate_secrets',
      target_type: 'datasource',
      metadata: { count: rotated, toVersion: keyring.current.version },
    });
  }
  return { rotated, skipped };
}

export async function runHousekeeping(now: () => number = Date.now): Promise<HousekeepingResult> {
  const service = createServiceSupabase();
  const result: HousekeepingResult = {
    cachePurged: 0,
    logRolledUp: 0,
    secretsRotated: 0,
    secretsSkipped: 0,
    rotationEnabled: Boolean(process.env.NOESIS_ENCRYPTION_KEY_PREVIOUS?.trim()),
    failed: [],
  };
  try {
    result.cachePurged = await purgeCache(service, now);
  } catch {
    result.failed.push('cachePurge');
  }
  try {
    result.logRolledUp = await rollupLog(service);
  } catch {
    result.failed.push('logRollup');
  }
  if (result.rotationEnabled) {
    try {
      const r = await rotateSecrets(service);
      result.secretsRotated = r.rotated;
      result.secretsSkipped = r.skipped;
    } catch {
      result.failed.push('rotation');
    }
  }
  return result;
}
