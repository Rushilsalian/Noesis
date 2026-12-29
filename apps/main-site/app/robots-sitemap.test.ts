import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrandRegistry } from '../lib/registry';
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
    expect(r.sitemap).toBe('https://www.usenoesis.dev/sitemap.xml');
    expect(r.rules).toEqual([{ userAgent: '*', allow: '/' }]);
  });
});

describe('sitemap', () => {
  it('generates studio, family, product, and legal routes from the registry', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toEqual([
      'https://www.usenoesis.dev',
      'https://www.usenoesis.dev/products',
      'https://www.usenoesis.dev/lab',
      'https://www.usenoesis.dev/pricing',
      'https://www.usenoesis.dev/about',
      'https://www.usenoesis.dev/open-source',
      'https://www.usenoesis.dev/guides',
      'https://www.usenoesis.dev/case-study',
      'https://www.usenoesis.dev/changelog',
      'https://www.usenoesis.dev/media',
      'https://www.usenoesis.dev/contact',
      'https://www.usenoesis.dev/legal/terms',
      'https://www.usenoesis.dev/legal/privacy',
      'https://www.usenoesis.dev/legal/acceptable-use',
      'https://www.usenoesis.dev/legal/atlas-data',
      'https://www.usenoesis.dev/families/data',
      'https://www.usenoesis.dev/families/geo',
      'https://www.usenoesis.dev/families/developer-ai',
      'https://www.usenoesis.dev/families/cloud',
      'https://www.usenoesis.dev/products/lineage',
      'https://www.usenoesis.dev/products/embed',
      'https://www.usenoesis.dev/products/gitql',
      'https://www.usenoesis.dev/products/atlas',
      'https://www.usenoesis.dev/products/terra',
      'https://www.usenoesis.dev/products/nook',
      'https://www.usenoesis.dev/products/patchwire',
      'https://www.usenoesis.dev/products/tandem',
      ...getBrandRegistry().guides.map((g) => `https://www.usenoesis.dev/guides/${g.slug}`),
    ]);
  });
  it('dates guides by their own frontmatter, not the build', () => {
    const [guide] = getBrandRegistry().guides;
    const entry = sitemap().find((e) => e.url.endsWith(`/guides/${guide?.slug}`));
    expect(entry?.lastModified).toEqual(new Date(guide?.updated ?? guide?.date ?? ''));
  });
});
