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
    expect(r.sitemap).toBe('https://usenoesis.dev/sitemap.xml');
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/' }]);
  });
});

describe('sitemap', () => {
  it('generates studio, family, product, and legal routes from the registry', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toEqual([
      'https://usenoesis.dev',
      'https://usenoesis.dev/products',
      'https://usenoesis.dev/pricing',
      'https://usenoesis.dev/about',
      'https://usenoesis.dev/open-source',
      'https://usenoesis.dev/case-study',
      'https://usenoesis.dev/changelog',
      'https://usenoesis.dev/contact',
      'https://usenoesis.dev/legal/terms',
      'https://usenoesis.dev/legal/privacy',
      'https://usenoesis.dev/legal/acceptable-use',
      'https://usenoesis.dev/legal/atlas-data',
      'https://usenoesis.dev/families/data',
      'https://usenoesis.dev/families/geo',
      'https://usenoesis.dev/families/developer-ai',
      'https://usenoesis.dev/families/cloud',
      'https://usenoesis.dev/products/lineage',
      'https://usenoesis.dev/products/embed',
      'https://usenoesis.dev/products/atlas',
      'https://usenoesis.dev/products/terra',
      'https://usenoesis.dev/products/patchwire',
      'https://usenoesis.dev/products/tandem',
      'https://usenoesis.dev/products/nook',
    ]);
  });
});
