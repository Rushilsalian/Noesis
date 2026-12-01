import { describe, expect, it } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { isSameOrigin, redirectToSignIn } from './http';

const url = 'http://localhost:3001/auth/sign-out';
const req = (origin?: string) =>
  new Request(url, { method: 'POST', headers: origin === undefined ? {} : { origin } });

describe('isSameOrigin', () => {
  it('allows missing origin', () => expect(isSameOrigin(req())).toBe(true));
  it('allows matching origin', () => expect(isSameOrigin(req('http://localhost:3001'))).toBe(true));
  it('normalises the origin', () =>
    expect(isSameOrigin(req('http://LOCALHOST:3001/'))).toBe(true));
  it('rejects other host, port, scheme', () => {
    expect(isSameOrigin(req('https://evil.example'))).toBe(false);
    expect(isSameOrigin(req('http://localhost:3000'))).toBe(false);
    expect(isSameOrigin(req('https://localhost:3001'))).toBe(false);
  });
  it('rejects null and malformed origin', () => {
    expect(isSameOrigin(req('null'))).toBe(false);
    expect(isSameOrigin(req('not a url'))).toBe(false);
    expect(isSameOrigin(req(''))).toBe(false);
  });
});

describe('redirectToSignIn', () => {
  it('preserves path+query in next, copies cookies, sets no-store', () => {
    const request = new NextRequest('https://app.example.com/app/w/acme?tab=2');
    const refreshed = NextResponse.next();
    refreshed.cookies.set('sb-token', 'abc');
    const res = redirectToSignIn(request, refreshed, '/sign-in');
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.pathname).toBe('/sign-in');
    expect(loc.searchParams.get('next')).toBe('/app/w/acme?tab=2');
    expect(res.cookies.get('sb-token')?.value).toBe('abc');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('isSameOrigin userinfo (security re-review INFO-B)', () => {
  it('rejects an Origin carrying userinfo', () => {
    const req = new Request('https://app.noesis.test/auth/sign-out', {
      method: 'POST',
      headers: { origin: 'https://evil.test@app.noesis.test' },
    });
    expect(isSameOrigin(req)).toBe(false);
  });
});
