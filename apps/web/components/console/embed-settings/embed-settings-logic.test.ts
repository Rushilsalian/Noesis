import { describe, expect, it } from 'vitest';
import type { ApiKeySummary } from '@noesis/shared';
import type { ClientError } from '../api';
import {
  canManageEmbed,
  describeKeyError,
  describeOriginError,
  formatWhen,
  revealReducer,
  shortId,
  sortKeys,
  validateKeyName,
} from './embed-settings-logic';

const key = (id: string, createdAt: string, revokedAt: string | null): ApiKeySummary => ({
  id,
  name: id,
  prefix: 'nk_abcdefgh',
  scopes: ['embed:mint'],
  createdAt,
  createdBy: null,
  lastUsedAt: null,
  revokedAt,
});
const err = (code: ClientError['code'], message = '', details?: ClientError['details']): ClientError => ({
  status: 409,
  code,
  message,
  ...(details ? { details } : {}),
});

describe('canManageEmbed', () => {
  it('allows owners and admins only', () => {
    expect(canManageEmbed('owner')).toBe(true);
    expect(canManageEmbed('admin')).toBe(true);
    expect(canManageEmbed('editor')).toBe(false);
    expect(canManageEmbed('viewer')).toBe(false);
  });
});

describe('revealReducer', () => {
  const reveal = { name: 'Prod', prefix: 'nk_abcdefgh', plaintext: 'nk_secret' };
  it('holds the plaintext while shown and drops it on close', () => {
    const shown = revealReducer(null, { type: 'show', reveal });
    expect(shown?.plaintext).toBe('nk_secret');
    const closed = revealReducer(shown, { type: 'close' });
    expect(closed).toBeNull();
    expect(JSON.stringify(closed)).not.toContain('nk_secret');
  });
});

describe('validateKeyName', () => {
  it('rejects blank and over-long names', () => {
    expect(validateKeyName('   ')).not.toBeNull();
    expect(validateKeyName('x'.repeat(81))).not.toBeNull();
    expect(validateKeyName(' Prod ')).toBeNull();
  });
});

describe('sortKeys', () => {
  it('puts active keys first, newest first', () => {
    const out = sortKeys([
      key('revoked-new', '2026-12-03T00:00:00Z', '2026-12-04T00:00:00Z'),
      key('active-old', '2026-12-01T00:00:00Z', null),
      key('active-new', '2026-12-02T00:00:00Z', null),
    ]).map((k) => k.id);
    expect(out).toEqual(['active-new', 'active-old', 'revoked-new']);
  });
});

describe('error descriptions', () => {
  it('maps the workspace limit and permission errors', () => {
    expect(describeKeyError(err('workspace_limit', 'At most 20.'))).toBe('At most 20.');
    expect(describeKeyError(err('forbidden'))).toMatch(/owners and admins/);
    expect(describeOriginError(err('forbidden'))).toMatch(/owners and admins/);
  });
  it('surfaces origin validation and duplicate messages from the API', () => {
    const dup = err('validation_failed', 'x', [{ path: 'origin', message: 'This origin is already allowed.' }]);
    expect(describeOriginError(dup)).toBe('This origin is already allowed.');
    const bad = err('validation_failed', 'Invalid', [
      { path: 'origin', message: 'Use an exact origin such as https://app.example.com (http only for localhost).' },
    ]);
    expect(describeOriginError(bad)).toMatch(/exact origin/);
  });
});

describe('formatting', () => {
  it('formats dates with a fallback', () => {
    expect(formatWhen(null, 'never')).toBe('never');
    expect(formatWhen('nope', 'never')).toBe('never');
    expect(formatWhen('2026-12-02T10:00:00Z', '', 'UTC')).toMatch(/2026/);
  });
  it('shortens ids', () => {
    expect(shortId('12345678-aaaa-bbbb-cccc-1234567890ab')).toBe('12345678');
    expect(shortId(null)).toBe('Unknown');
  });
});
