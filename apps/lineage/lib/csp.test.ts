import { afterEach, describe, expect, it, vi } from 'vitest';
import { lineageCsp } from './csp';

afterEach(() => vi.unstubAllEnvs());

describe('lineageCsp', () => {
  it('allows blob: workers and the Supabase Storage host, and nothing else for connect', () => {
    vi.stubEnv('SUPABASE_URL', 'https://abc.supabase.co/rest');
    const csp = lineageCsp(false);
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-eval');
  });

  it('allows unsafe-eval only in development', () => {
    expect(lineageCsp(true)).toContain("'unsafe-eval'");
  });
});
