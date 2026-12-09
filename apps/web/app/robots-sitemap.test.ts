import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from './robots';
import sitemap from './sitemap';

afterEach(() => vi.unstubAllEnvs());

describe('web robots', () => {
  it('blocks everything outside production', () => {
    for (const env of ['', 'preview', 'development']) {
      vi.stubEnv('VERCEL_ENV', env);
      expect(robots()).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] });
    }
  });
  it('keeps private areas out and points to the app-host sitemap in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const r = robots();
    expect(r.sitemap).toBe('https://app.usenoesis.dev/sitemap.xml');
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/', disallow: ['/api/', '/app/', '/admin/'] }]);
  });
});

describe('web sitemap', () => {
  it('lists only app-host public routes', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls.every((u) => u.startsWith('https://app.usenoesis.dev/'))).toBe(true);
    expect(urls).toContain('https://app.usenoesis.dev/docs/embed');
    expect(urls.some((u) => /^\/(app|admin|sign-in|auth|cli|api)(\/|$)/.test(new URL(u).pathname))).toBe(false);
    expect(urls.some((u) => u.includes('/lineage/s/'))).toBe(false);
  });
});
