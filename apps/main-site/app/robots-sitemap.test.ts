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
    expect(r.sitemap).toBe('https://noesis-site.vercel.app/sitemap.xml');
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/' }]);
  });
});

describe('sitemap', () => {
  it('lists only main-site routes', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toEqual([
      'https://noesis-site.vercel.app',
      'https://noesis-site.vercel.app/lineage',
      'https://noesis-site.vercel.app/embed',
      'https://noesis-site.vercel.app/atlas',
      'https://noesis-site.vercel.app/gitql',
      'https://noesis-site.vercel.app/about',
      'https://noesis-site.vercel.app/contact',
      'https://noesis-site.vercel.app/legal/terms',
      'https://noesis-site.vercel.app/legal/privacy',
      'https://noesis-site.vercel.app/legal/acceptable-use',
      'https://noesis-site.vercel.app/legal/atlas-data',
    ]);
  });
});
