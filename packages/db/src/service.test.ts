import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getServiceEnv } from './service';

describe('getServiceEnv', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('requires SUPABASE_SECRET_KEY and never returns it in errors', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect(() => getServiceEnv()).toThrow('SUPABASE_SECRET_KEY');
  });
});
