import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from './robots';
import sitemap from './sitemap';

afterEach(() => vi.unstubAllEnvs());

describe('atlas robots', () => {
  it('blocks everything outside production', () => {
    for (const env of ['', 'preview', 'development']) {
      vi.stubEnv('VERCEL_ENV', env);
      expect(robots()).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] });
    }
  });
  it('allows the landing page, hides the gated map, and points to the atlas-host sitemap', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const r = robots();
    expect(r.sitemap).toBe('https://atlas.usenoesis.dev/sitemap.xml');
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/', disallow: ['/api/', '/map'] }]);
  });
});

describe('atlas sitemap', () => {
  it('lists only the public landing page on the atlas host', () => {
    expect(sitemap().map((e) => e.url)).toEqual(['https://atlas.usenoesis.dev']);
  });
});
