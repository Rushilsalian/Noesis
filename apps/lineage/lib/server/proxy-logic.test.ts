import { describe, expect, it } from 'vitest';
import { isProtectedPath, needsNoindex } from './proxy-logic';

describe('proxy-logic', () => {
  it('protects /cli/* and /w/* only', () => {
    for (const p of ['/cli/device', '/cli/tokens', '/cli', '/w/acme/scans', '/w']) {
      expect(isProtectedPath(p), p).toBe(true);
    }
    for (const p of ['/', '/docs', '/s/abc', '/sign-in', '/api/v1/cli/device', '/clip', '/wow']) {
      expect(isProtectedPath(p), p).toBe(false);
    }
  });

  it('marks shared reports noindex', () => {
    expect(needsNoindex('/s/abc')).toBe(true);
    expect(needsNoindex('/docs')).toBe(false);
  });
});
