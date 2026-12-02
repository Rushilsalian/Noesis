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
  ])('%s -> %s', (p, expected) => {
    expect(skipsSessionRefresh(p)).toBe(expected);
  });
});
