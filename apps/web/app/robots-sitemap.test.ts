import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from './robots';
import sitemap from './sitemap';

afterEach(() => vi.unstubAllEnvs());

describe('robots', () => {
  it('blocks everything outside production', () => {
    for (const env of ['', 'preview', 'development']) {
      vi.stubEnv('VERCEL_ENV', env);
      expect(robots()).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] });
    }
  });
  it('allows / and hides private areas in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const r = robots();
    expect(r.sitemap).toBe('https://noesis.vercel.app/sitemap.xml');
    const rule = (r.rules as { allow: string; disallow: string[] }[])[0]!;
    expect(rule.allow).toBe('/');
    expect(rule.disallow).toEqual(['/app', '/api', '/auth', '/cli', '/sign-in', '/lineage/s/']);
  });
});

describe('sitemap', () => {
  it('lists marketing, viewer and docs routes only', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toHaveLength(12);
    expect(urls).toContain('https://noesis.vercel.app');
    expect(urls).toContain('https://noesis.vercel.app/lineage/view');
    expect(urls).toContain('https://noesis.vercel.app/docs/embed/theming');
    expect(urls.some((u) => u.includes('/app') || u.includes('/lineage/s/'))).toBe(false);
  });
});
