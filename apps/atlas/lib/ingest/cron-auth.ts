import { createHash, timingSafeEqual } from 'node:crypto';

const MIN_SECRET_LENGTH = 16;

/**
 * Constant-time check of `Authorization: Bearer <CRON_SECRET>`. Fails closed when the secret
 * is unset or too short. Both sides are hashed first so lengths never leak through timing.
 */
export function isCronAuthorised(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return false;
  const expected = createHash('sha256').update(`Bearer ${secret}`, 'utf8').digest();
  const given = createHash('sha256').update(authorization ?? '', 'utf8').digest();
  return timingSafeEqual(expected, given);
}
