import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const limit = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('./service', () => ({
  createServiceSupabase: () => ({ from: () => ({ select: () => ({ limit }) }) }),
}));

import { handleDbHealthCheck } from './health';

const SECRET = 'cron-secret-test-value';
const req = (auth?: string) =>
  new Request('https://example.test/api/cron/db-health', auth ? { headers: { authorization: auth } } : {});

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', SECRET);
  limit.mockReset().mockResolvedValue({ data: [], error: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('handleDbHealthCheck', () => {
  it('rejects a missing or wrong secret without querying', async () => {
    expect((await handleDbHealthCheck(req())).status).toBe(401);
    expect((await handleDbHealthCheck(req('Bearer nope'))).status).toBe(401);
    expect(limit).not.toHaveBeenCalled();
  });

  it('fails closed when CRON_SECRET is unset', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await handleDbHealthCheck(req('Bearer '))).status).toBe(401);
  });

  it('queries the database and returns ok', async () => {
    const res = await handleDbHealthCheck(req(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(limit).toHaveBeenCalledWith(1);
  });

  it('returns 503 when the query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    limit.mockResolvedValue({ data: null, error: { code: 'PGRST000' } });
    expect((await handleDbHealthCheck(req(`Bearer ${SECRET}`))).status).toBe(503);
  });
});
