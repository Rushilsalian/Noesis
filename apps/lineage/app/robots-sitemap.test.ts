import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from './robots';
import sitemap from './sitemap';

afterEach(() => vi.unstubAllEnvs());

describe('lineage robots and sitemap', () => {
  it('blocks everything outside production', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(robots()).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] });
  });
  it('keeps private areas out and points to its own sitemap in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(robots()).toEqual({
      rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/cli/', '/w/'] }],
      sitemap: 'https://lineage.usenoesis.dev/sitemap.xml',
    });
  });
  it('lists only public routes', () => {
    expect(sitemap().map((e) => new URL(e.url).pathname)).toEqual(['/', '/docs', '/pricing']);
  });
});
