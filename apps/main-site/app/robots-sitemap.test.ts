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
  it('allows / and points to sitemap in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const r = robots();
    expect(r.sitemap).toBe('https://noesis-site.vercel.app/sitemap.xml');
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/' }]);
  });
});

describe('sitemap', () => {
  it('generates studio, family, product, and legal routes from the registry', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toEqual([
      'https://noesis-site.vercel.app',
      'https://noesis-site.vercel.app/products',
      'https://noesis-site.vercel.app/pricing',
      'https://noesis-site.vercel.app/about',
      'https://noesis-site.vercel.app/open-source',
      'https://noesis-site.vercel.app/changelog',
      'https://noesis-site.vercel.app/contact',
      'https://noesis-site.vercel.app/legal/terms',
      'https://noesis-site.vercel.app/legal/privacy',
      'https://noesis-site.vercel.app/legal/acceptable-use',
      'https://noesis-site.vercel.app/legal/atlas-data',
      'https://noesis-site.vercel.app/families/data',
      'https://noesis-site.vercel.app/families/geo',
      'https://noesis-site.vercel.app/families/developer-ai',
      'https://noesis-site.vercel.app/families/cloud',
      'https://noesis-site.vercel.app/products/lineage',
      'https://noesis-site.vercel.app/products/embed',
      'https://noesis-site.vercel.app/products/atlas',
      'https://noesis-site.vercel.app/products/terra',
      'https://noesis-site.vercel.app/products/patchwire',
      'https://noesis-site.vercel.app/products/tandem',
      'https://noesis-site.vercel.app/products/nook',
    ]);
  });
});
