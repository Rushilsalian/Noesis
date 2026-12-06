import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('next.config headers', () => {
  it('applies baseline headers globally and forbids framing on /app only', async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    expect(rules.map((r) => r.source)).toEqual(['/:path*', '/app/:path*']);
    const globalH = Object.fromEntries(rules[0]!.headers.map((x) => [x.key, x.value]));
    expect(globalH['X-Content-Type-Options']).toBe('nosniff');
    expect(globalH['X-Frame-Options']).toBeUndefined();
    const appH = Object.fromEntries(rules[1]!.headers.map((x) => [x.key, x.value]));
    expect(appH['Content-Security-Policy']).toBe("frame-ancestors 'none'");
    expect(appH['X-Frame-Options']).toBe('DENY');
  });
  it('does not transpile noesis-embed', () => {
    expect(nextConfig.transpilePackages).not.toContain('noesis-embed');
  });
});
