import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';
import { lineageAppOrigin, lineageRedirects } from './lineage-redirects';

describe('lineage redirects', () => {
  it('308-redirects old pages to the lineage app (default host)', async () => {
    const rules = (await nextConfig.redirects?.()) ?? [];
    expect(rules).toEqual(lineageRedirects());
    const by = Object.fromEntries(rules.map((r) => [r.source, r]));
    expect(by['/lineage']).toMatchObject({ destination: 'https://lineage.usenoesis.dev/', permanent: true });
    expect(by['/lineage/s/:slug']?.destination).toBe('https://lineage.usenoesis.dev/s/:slug');
    expect(by['/docs/lineage']?.destination).toBe('https://lineage.usenoesis.dev/docs');
    expect(by['/cli/:path*']?.destination).toBe('https://lineage.usenoesis.dev/cli/:path*');
  });

  it('never redirects the API mounts', () => {
    for (const r of lineageRedirects()) expect(r.source.startsWith('/api')).toBe(false);
  });

  it('honours NEXT_PUBLIC_LINEAGE_APP_URL and ignores invalid values', () => {
    expect(lineageAppOrigin('http://localhost:3003/')).toBe('http://localhost:3003');
    expect(lineageAppOrigin('javascript:alert(1)')).toBe('https://lineage.usenoesis.dev');
    expect(lineageAppOrigin('nope')).toBe('https://lineage.usenoesis.dev');
    expect(lineageAppOrigin(undefined)).toBe('https://lineage.usenoesis.dev');
  });
});
