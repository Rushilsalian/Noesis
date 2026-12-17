import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServiceSupabase } from './service';

const MIN_SECRET_LENGTH = 16;
const HEADERS = { 'cache-control': 'no-store' } as const;

/** Fails closed when CRON_SECRET is unset or too short; hashes both sides before comparing. */
function isAuthorised(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return false;
  const expected = createHash('sha256').update(`Bearer ${secret}`, 'utf8').digest();
  const given = createHash('sha256').update(authorization ?? '', 'utf8').digest();
  return timingSafeEqual(expected, given);
}

/**
 * Daily Vercel Cron target: runs one tiny read so the Supabase project is not paused for
 * inactivity. The row is discarded and never returned or logged.
 */
export async function handleDbHealthCheck(request: Request): Promise<Response> {
  if (!isAuthorised(request.headers.get('authorization'), process.env.CRON_SECRET?.trim())) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers: HEADERS });
  }
  try {
    const { error } = await createServiceSupabase().from('noesis_users').select('id').limit(1);
    if (error) throw new Error(error.code || 'query_failed');
    return Response.json({ ok: true }, { status: 200, headers: HEADERS });
  } catch (err) {
    console.error('db-health failed:', err instanceof Error ? err.message : 'unknown');
    return Response.json({ ok: false }, { status: 503, headers: HEADERS });
  }
}
