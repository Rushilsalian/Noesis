import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getServiceEnv } from './service';

afterEach(() => vi.unstubAllEnvs());

describe('service env', () => {
  it('service env requires the secret key', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect(() => getServiceEnv()).toThrow(/SUPABASE_SECRET_KEY/);
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sk');
    expect(getServiceEnv().SUPABASE_SECRET_KEY).toBe('sk');
  });
});
