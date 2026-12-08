import { afterEach, describe, expect, it, vi } from 'vitest';
import { getServerSupabaseEnv } from './env';

describe('getServerSupabaseEnv', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('parses valid server env without requiring an anon key', () => {
    const env = getServerSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'sk',
    });
    expect(env.SUPABASE_URL).toBe('https://example.supabase.co');
    expect(env.SUPABASE_SECRET_KEY).toBe('sk');
  });

  it('never leaks secret values in error messages', () => {
    try {
      getServerSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url-secret-value',
        SUPABASE_SECRET_KEY: 'super-secret-value',
      });
      expect.fail('should throw');
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain('SUPABASE_URL');
      expect(msg).not.toContain('secret-value');
    }
  });
});
