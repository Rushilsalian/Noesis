import { describe, expect, it } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { isProtectedPath, redirectToSignIn } from './proxy-logic';

describe('isProtectedPath', () => {
  it.each([
    ['/app', true],
    ['/app/w/acme', true],
    ['/application', false],
    ['/sign-in', false],
    ['/', false],
    ['/api/v1/workspaces', false],
  ])('%s -> %s', (p, expected) => {
    expect(isProtectedPath(p)).toBe(expected);
  });
});

describe('redirectToSignIn', () => {
  it('preserves path+query in next and copies refreshed cookies', () => {
    const request = new NextRequest('https://app.example.com/app/w/acme?tab=2');
    const refreshed = NextResponse.next();
    refreshed.cookies.set('sb-token', 'abc');
    const res = redirectToSignIn(request, refreshed);
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.pathname).toBe('/sign-in');
    expect(loc.searchParams.get('next')).toBe('/app/w/acme?tab=2');
    expect(res.cookies.get('sb-token')?.value).toBe('abc');
  });
});
