import 'server-only';
import { createServiceSupabase } from '@noesis/db/service';
import type { WaitlistDeps } from '../waitlist';

const RATE_LIMIT_WINDOW_S = 60;
const RATE_LIMIT_MAX_PER_IP = 10;

export function createWaitlistDbDeps(): WaitlistDeps {
  return {
    async checkRateLimit(bucketKey) {
      const db = createServiceSupabase();
      const { data, error } = await db.rpc('noesis_rate_limit_hit', {
        p_keys: [bucketKey],
        p_limits: [RATE_LIMIT_MAX_PER_IP],
        p_window_seconds: RATE_LIMIT_WINDOW_S,
      });
      if (error) throw new Error('rate_limit_unavailable');
      const row = Array.isArray(data) ? data[0] : null;
      if (!row || typeof row.allowed !== 'boolean') throw new Error('rate_limit_bad_reply');
      return {
        allowed: row.allowed,
        retryAfterS: Math.max(1, Math.min(3600, Number(row.retry_after_s) || 1)),
      };
    },
    async insertEntry(entry) {
      const db = createServiceSupabase();
      const { error } = await db.from('noesis_waitlist').insert({
        product_slug: entry.productSlug,
        email: entry.email,
        name: entry.name ?? null,
        company: entry.company ?? null,
        role: entry.role ?? null,
        source: entry.source ?? null,
        consent: entry.consent,
      });
      if (!error) return { alreadyJoined: false };
      if (error.code === '23505') return { alreadyJoined: true };
      throw new Error('waitlist_insert_failed');
    },
  };
}

