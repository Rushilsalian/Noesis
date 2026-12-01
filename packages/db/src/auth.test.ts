import { beforeEach, describe, expect, it, vi } from 'vitest';

const exchangeCodeForSession = vi.fn();
const verifyOtp = vi.fn();
vi.mock('./server', () => ({
  createServerSupabase: async () => ({ auth: { exchangeCodeForSession, verifyOtp } }),
}));

import { handleAuthCallback, safeNext } from './auth';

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
});

describe('handleAuthCallback', () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    verifyOtp.mockReset().mockResolvedValue({ error: null });
  });
  const call = (qs: string) =>
    handleAuthCallback(new Request(`https://noesis.test/auth/callback?${qs}`), {
      fallback: '/app',
    });

  it('exchanges code and redirects to next', async () => {
    const res = await call('code=abc&next=/app/acme');
    expect(exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://noesis.test/app/acme');
  });
  it('verifies token_hash and type', async () => {
    const res = await call('token_hash=h&type=magiclink');
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'h', type: 'magiclink' });
    expect(res.headers.get('location')).toBe('https://noesis.test/app');
  });
  it('uses fallback for malicious next', async () => {
    const res = await call('code=abc&next=//evil.com');
    expect(res.headers.get('location')).toBe('https://noesis.test/app');
  });
  it('redirects to sign-in on exchange error', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: 'x' } });
    const res = await call('code=abc');
    expect(res.headers.get('location')).toBe('https://noesis.test/sign-in?error=callback');
  });
  it('redirects to sign-in on verify error, thrown error, bad type or no params', async () => {
    verifyOtp.mockResolvedValue({ error: { message: 'x' } });
    expect((await call('token_hash=h&type=email')).headers.get('location')).toContain('error=callback');
    verifyOtp.mockRejectedValue(new Error('boom'));
    expect((await call('token_hash=h&type=email')).headers.get('location')).toContain('error=callback');
    expect((await call('token_hash=h&type=bogus')).headers.get('location')).toContain('error=callback');
    expect((await call('')).headers.get('location')).toContain('error=callback');
  });
});
