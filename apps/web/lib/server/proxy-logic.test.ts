import { describe, expect, it } from 'vitest';
import { isProtectedPath, needsNoindex, skipsSessionRefresh } from './proxy-logic';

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

describe('needsNoindex', () => {
  it.each([
    ['/lineage/s/abc', true],
    ['/lineage/s', true],
    ['/lineage', false],
    ['/lineage/sx', false],
    ['/app', false],
  ])('%s -> %s', (p, expected) => {
    expect(needsNoindex(p)).toBe(expected);
  });
});

describe('skipsSessionRefresh', () => {
  it.each([
    ['/api/v1/embed-tokens', true],
    ['/api/v1/embed/query', true],
    ['/api/v1/embed/dashboards/abc', true],
    ['/api/v1/embed-origins', false],
    ['/api/v1/embedded', false],
    ['/api/v1/dashboards', false],
    ['/app', false],
    ['/', true],
    ['/lineage', true],
    ['/embed', true],
    ['/atlas', true],
    ['/about', true],
    ['/contact', true],
    ['/robots.txt', true],
    ['/sitemap.xml', true],
    ['/opengraph-image', true],
    ['/opengraph-image-1a2b3c', true],
    ['/lineage/view', false],
    ['/lineage/s/x', false],
    ['/lineage/', false],
    ['/embed/x', false],
    ['/about/', false],
    ['/app/w/acme', false],
    ['/sign-in', false],
    ['/auth/callback', false],
    ['/docs/embed', false],
    ['/opengraph-imagefoo', false],
  ])('%s -> %s', (p, expected) => {
    expect(skipsSessionRefresh(p)).toBe(expected);
  });
});
