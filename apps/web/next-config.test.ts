import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('next.config headers', () => {
  it('applies baseline headers globally and forbids framing on /app only', async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const headersFor = (source: string): Record<string, string> => {
      const rule = rules.find((r) => r.source === source);
      expect(rule, `header rule for ${source}`).toBeDefined();
      return Object.fromEntries(rule!.headers.map((x) => [x.key, x.value]));
    };

    const globalH = headersFor('/:path*');
    expect(globalH['X-Content-Type-Options']).toBe('nosniff');
    expect(globalH['X-Frame-Options']).toBeUndefined();
    expect(globalH['Content-Security-Policy']).toBeUndefined();

    const appH = headersFor('/app/:path*');
    expect(appH['Content-Security-Policy']).toBe("frame-ancestors 'none'");
    expect(appH['X-Frame-Options']).toBe('DENY');

    // Only /app forbids framing; every other rule leaves embeds frameable.
    const framingRules = rules.filter((r) => r.headers.some((x) => x.key === 'X-Frame-Options'));
    expect(framingRules.map((r) => r.source)).toEqual(['/app/:path*']);
  });

  it('keeps sign-in, auth and CLI pages out of search results', async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    for (const source of ['/sign-in', '/auth/:path*', '/cli/:path*']) {
      const rule = rules.find((r) => r.source === source);
      expect(rule?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
    }
  });

  it('does not transpile noesis-embed', () => {
    expect(nextConfig.transpilePackages).not.toContain('noesis-embed');
  });
});
