import { describe, expect, it } from 'vitest';
import { buildCallbackUrl, isPlausibleEmail, isValidOtpCode, safeNext } from './redirect';

describe('safeNext', () => {
  const fb = '/app';
  it.each([
    ['//evil.com'],
    ['/\\evil.com'],
    ['https://evil.com'],
    ['http://evil.com/app'],
    ['%2F%2Fevil.com'],
    ['/%2F%2Fevil.com'],
    ['/%5Cevil.com'],
    ['javascript:alert(1)'],
    ['/a\nb'],
    ['/a\tb'],
    ['/a\u0000b'],
    ['/a b'],
    ['/a\\b'],
    ['/%zz'],
    ['/\t/evil.test'],
    ['/\n/evil.test'],
    ['/\r/evil.test'],
    ['/%09/evil.test'],
    ['/%0a/evil.test'],
    ['/%0d/evil.test'],
    ['app'],
    [''],
    [null],
    [undefined],
  ])('rejects %j', (input) => {
    expect(safeNext(input as string | null | undefined, fb)).toBe(fb);
  });
  it.each(['/app', '/app/acme?x=1#h', '/', '/app/new'])('accepts %s', (p) => {
    expect(safeNext(p, fb)).toBe(p);
  });
  it('never yields a cross-origin URL', () => {
    const inputs = ['/\t/evil.test', '/\n/evil.test', '/\r/evil.test', '/%09/evil.test', '//evil.test'];
    for (const i of inputs) {
      expect(new URL(safeNext(i, '/app'), 'https://x.test').origin).toBe('https://x.test');
    }
  });
});

describe('auth helpers', () => {
  it('validates emails with a 254 cap', () => {
    expect(isPlausibleEmail(' a@b.co ')).toBe(true);
    expect(isPlausibleEmail('a@b')).toBe(false);
    expect(isPlausibleEmail('a b@c.com')).toBe(false);
    expect(isPlausibleEmail('')).toBe(false);
    expect(isPlausibleEmail(`${'a'.repeat(250)}@b.co`)).toBe(false);
  });
  it('validates 6-10 digit codes', () => {
    expect(isValidOtpCode('123456')).toBe(true);
    expect(isValidOtpCode('1234567890')).toBe(true);
    expect(isValidOtpCode('12345')).toBe(false);
    expect(isValidOtpCode('12345678901')).toBe(false);
    expect(isValidOtpCode('12345a')).toBe(false);
  });
  it('builds an encoded callback url', () => {
    expect(buildCallbackUrl('https://x.test', '/app/a?b=1')).toBe(
      'https://x.test/auth/callback?next=%2Fapp%2Fa%3Fb%3D1',
    );
  });
});

describe('safeNext dot-segment normalisation (security re-review LOW-A)', () => {
  it.each(['/..//evil.test', '/%2e%2e//evil.test', '/x/..//evil.test', '/.//evil.test'])(
    'never returns a path starting with // for %s',
    (p) => {
      const out = safeNext(p, '/app');
      expect(out.startsWith('//')).toBe(false);
      expect(new URL(out, 'https://x.test').origin).toBe('https://x.test');
    },
  );
  it('keeps normal paths and queries intact', () => {
    expect(safeNext('/app/acme?tab=1#top', '/app')).toBe('/app/acme?tab=1#top');
  });
});
