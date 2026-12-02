import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('next.config headers', () => {
  it('forbids framing the console (/app) only', async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    expect(rules.map((r) => r.source)).toEqual(['/app/:path*']);
    const h = Object.fromEntries(rules[0]!.headers.map((x) => [x.key, x.value]));
    expect(h['Content-Security-Policy']).toBe("frame-ancestors 'none'");
    expect(h['X-Frame-Options']).toBe('DENY');
  });
  it('does not transpile @noesis/embed', () => {
    expect(nextConfig.transpilePackages).not.toContain('@noesis/embed');
  });
});
