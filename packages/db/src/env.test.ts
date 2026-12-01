import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPublicEnv, getServiceEnv } from './env';

afterEach(() => vi.unstubAllEnvs());

describe('env', () => {
  it('parses public env', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
    expect(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL).toBe('https://example.supabase.co');
  });
  it('public env does not need the secret key', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect(() => getPublicEnv()).not.toThrow();
  });
  it('throws naming bad vars, not values', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'not-a-url-secret-value');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    try {
      getPublicEnv();
      expect.unreachable();
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain('NEXT_PUBLIC_SUPABASE_URL');
      expect(msg).toContain('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
      expect(msg).not.toContain('not-a-url-secret-value');
    }
  });
  it('service env requires the secret key', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    expect(() => getServiceEnv()).toThrow(/SUPABASE_SECRET_KEY/);
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sk');
    expect(getServiceEnv().SUPABASE_SECRET_KEY).toBe('sk');
  });
});
