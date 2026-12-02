import { describe, expect, it, vi } from 'vitest';
import { API_KEY_REGEX } from '@noesis/shared';
import { generateApiKey, apiKeyPrefix, hashApiKey, rowToApiKeySummary } from './keys';
import { normalizeEmbedOrigin } from './origins';
import { LAST_USED_THROTTLE_MS, verifyApiKey } from './verify';
import type { Db } from '../db';
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));

describe('api key generation and hashing', () => {
  it('generates nk_ + 43 base62 chars, unique, with an 11-char prefix', () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a).toMatch(API_KEY_REGEX);
    expect(a).not.toBe(b);
    expect(apiKeyPrefix(a)).toMatch(/^nk_[A-Za-z0-9]{8}$/);
    expect(a.startsWith(apiKeyPrefix(a))).toBe(true);
  });

  it('hashes to 64-char lowercase hex, deterministically', () => {
    const k = generateApiKey();
    expect(hashApiKey(k)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashApiKey(k)).toBe(hashApiKey(k));
    expect(hashApiKey(k)).not.toBe(hashApiKey(generateApiKey()));
    expect(hashApiKey('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('summary exposes only the public fields', () => {
    const s = rowToApiKeySummary({
      id: '11111111-1111-4111-8111-111111111111',
      workspace_id: '22222222-2222-4222-8222-222222222222',
      name: 'Prod',
      key_prefix: 'nk_abcdefgh',
      scopes: ['embed:mint'],
      created_at: '2026-12-02T00:00:00+00:00',
      created_by: null,
      last_used_at: null,
      revoked_at: null,
    });
    expect(Object.keys(s).sort()).toEqual(
      ['createdAt', 'createdBy', 'id', 'lastUsedAt', 'name', 'prefix', 'revokedAt', 'scopes'].sort(),
    );
  });
});

describe('normalizeEmbedOrigin', () => {
  it.each([
    ['https://app.example.com', 'https://app.example.com'],
    ['https://x.com:443', 'https://x.com'],
    ['HTTPS://APP.Example.COM', 'https://app.example.com'],
    ['https://x.com/', 'https://x.com'],
    ['  https://x.com:8443  ', 'https://x.com:8443'],
    ['http://localhost:3000', 'http://localhost:3000'],
    ['http://127.0.0.1:5173', 'http://127.0.0.1:5173'],
    ['http://LOCALHOST', 'http://localhost'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeEmbedOrigin(input)).toBe(expected);
  });

  it.each([
    'https://*.example.com',
    '*.example.com',
    'https://x.com/path',
    'https://x.com?a=1',
    'https://x.com#frag',
    'https://user:pw@x.com',
    'https://x.com@evil.com',
    'https://x.com\\@evil.com',
    'http://example.com',
    'http://localhost.evil.com',
    'https://x.com:65536',
    'https://x.com:0',
    'ftp://x.com',
    'javascript:alert(1)',
    'x.com',
    '',
    'https://',
    'https://x.com.',
    'https://x.com\n.evil.com',
    `https://${'a'.repeat(300)}.com`,
  ])('rejects %j', (input) => {
    expect(normalizeEmbedOrigin(input)).toBeNull();
  });
});

describe('verifyApiKey', () => {
  const KEY = generateApiKey();
  type Row = { id: string; workspace_id: string; last_used_at: string | null } | null;

  function fakeDb(row: Row, error = false) {
    const calls: { op: string; filters: [string, unknown][]; values?: unknown }[] = [];
    function mk(op: string) {
      const call: { op: string; filters: [string, unknown][]; values?: unknown } = { op, filters: [] };
      calls.push(call);
      const b: Record<string, unknown> = {};
      const chain = (name: string) => (col: string, v: unknown) => {
        call.filters.push([`${name}:${col}`, v]);
        return b;
      };
      Object.assign(b, {
        eq: chain('eq'),
        is: chain('is'),
        contains: chain('contains'),
        maybeSingle: () => Promise.resolve({ data: row, error: error ? { code: 'XX000' } : null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(ok),
      });
      return b;
    }
    const db = {
      from: () => ({
        select: () => mk('select'),
        update: (v: unknown) => {
          const b = mk('update');
          calls[calls.length - 1]!.values = v;
          return b;
        },
      }),
    };
    return { db: db as unknown as Db, calls };
  }
  const now = () => new Date('2026-12-02T12:00:00Z');

  it('looks up by hash, unrevoked, with the mint scope; updates last_used_at when stale', async () => {
    const f = fakeDb({ id: 'k1', workspace_id: 'w1', last_used_at: null });
    const r = await verifyApiKey(KEY, { db: f.db, now });
    expect(r).toEqual({ apiKeyId: 'k1', workspaceId: 'w1' });
    const sel = f.calls[0]!;
    expect(sel.filters).toContainEqual(['eq:key_hash', hashApiKey(KEY)]);
    expect(sel.filters).toContainEqual(['is:revoked_at', null]);
    expect(sel.filters).toContainEqual(['contains:scopes', ['embed:mint']]);
    expect(f.calls.some((c) => c.op === 'update')).toBe(true);
  });

  it('throttles last_used_at to once a minute', async () => {
    const recent = new Date(now().getTime() - LAST_USED_THROTTLE_MS + 1000).toISOString();
    const f = fakeDb({ id: 'k1', workspace_id: 'w1', last_used_at: recent });
    await verifyApiKey(KEY, { db: f.db, now });
    expect(f.calls.some((c) => c.op === 'update')).toBe(false);
  });

  it('returns null for unknown or revoked keys and malformed input (still queries)', async () => {
    const f = fakeDb(null);
    expect(await verifyApiKey(KEY, { db: f.db, now })).toBeNull();
    const g = fakeDb({ id: 'k1', workspace_id: 'w1', last_used_at: null });
    expect(await verifyApiKey('nk_short', { db: g.db, now })).toBeNull();
    expect(g.calls.some((c) => c.op === 'update')).toBe(false);
    expect(g.calls.length).toBe(1);
  });

  it('throws on a database error instead of returning null', async () => {
    const f = fakeDb(null, true);
    await expect(verifyApiKey(KEY, { db: f.db, now })).rejects.toThrow('api_key_lookup_failed');
  });
});
