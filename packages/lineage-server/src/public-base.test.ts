import { describe, expect, it } from 'vitest';
import { resolvePublicBase } from './public-base';

const request = new Request('https://forged.example/api/v1/cli/device', { method: 'POST' });

describe('resolvePublicBase', () => {
  it('uses the configured origin, dropping any path', () => {
    expect(resolvePublicBase('https://lineage.usenoesis.dev/x/', request, 'production')).toBe(
      'https://lineage.usenoesis.dev',
    );
  });

  it('falls back to the request origin outside production', () => {
    expect(resolvePublicBase(undefined, request, 'preview')).toBe('https://forged.example');
    expect(resolvePublicBase('not a url', request, undefined)).toBe('https://forged.example');
    expect(resolvePublicBase('http://localhost:3003', request, 'development')).toBe('http://localhost:3003');
  });

  it('never uses the Host header in production', () => {
    expect(() => resolvePublicBase(undefined, request, 'production')).toThrow();
    expect(() => resolvePublicBase('  ', request, 'production')).toThrow();
    expect(() => resolvePublicBase('not a url', request, 'production')).toThrow();
  });

  it('rejects http in production', () => {
    expect(() => resolvePublicBase('http://lineage.usenoesis.dev', request, 'production')).toThrow();
  });
});
