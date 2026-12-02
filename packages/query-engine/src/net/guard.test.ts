import { describe, expect, it } from 'vitest';
import {
  NetError,
  assertHostAllowed,
  isBlockedAddress,
  isOwnSupabaseHost,
  isOwnSupabasePooler,
  privateHostsAllowed,
  resolvePinnedHost,
} from './guard';

describe('isBlockedAddress', () => {
  const blocked = [
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '100.64.0.1',
    '169.254.169.254',
    '0.0.0.0',
    '0.1.2.3',
    '224.0.0.1',
    '255.255.255.255',
    '240.0.0.1',
    '::1',
    '::',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::7f00:1',
    '::a9fe:a9fe',
    '::a00:1',
    '::ffff:169.254.169.254',
    '::ffff:10.1.2.3',
    '64:ff9b::7f00:1',
    'not-an-ip',
  ];
  for (const ip of blocked) {
    it(`blocks ${ip}`, () => expect(isBlockedAddress(ip)).toBe(true));
  }
  const allowed = ['8.8.8.8', '1.1.1.1', '52.1.2.3', '172.32.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'];
  for (const ip of allowed) {
    it(`allows ${ip}`, () => expect(isBlockedAddress(ip)).toBe(false));
  }
});

describe('privateHostsAllowed', () => {
  it('needs the flag set to exactly 1', () => {
    expect(privateHostsAllowed({})).toBe(false);
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: 'true' })).toBe(false);
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: '1' })).toBe(true);
  });
  it('is never allowed on Vercel', () => {
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: '1', VERCEL_ENV: 'preview' })).toBe(false);
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: '1', VERCEL_ENV: 'production' })).toBe(false);
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: '1', VERCEL: '1' })).toBe(false);
  });
  it('is never allowed in a production build', () => {
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: '1', NODE_ENV: 'production' })).toBe(false);
    expect(privateHostsAllowed({ NOESIS_ALLOW_PRIVATE_DATASOURCES: '1', NODE_ENV: 'development' })).toBe(true);
  });
});

const lookupTo = (...addrs: string[]) => async () =>
  addrs.map((address) => ({ address, family: (address.includes(':') ? 6 : 4) as 4 | 6 }));

async function code(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof NetError ? e.code : 'other';
  }
}

describe('resolvePinnedHost', () => {
  it('returns the resolved IP to pin the connection to', async () => {
    const r = await resolvePinnedHost('db.example.com', { env: {}, lookup: lookupTo('93.184.216.34') });
    expect(r).toEqual({ address: '93.184.216.34', family: 4 });
  });
  it('rejects a hostname resolving to a private address', async () => {
    expect(await code(resolvePinnedHost('evil.example.com', { env: {}, lookup: lookupTo('10.0.0.5') }))).toBe(
      'blocked_host',
    );
  });
  it('rejects when any of several records is private (rebinding mix)', async () => {
    expect(
      await code(resolvePinnedHost('mix.example.com', { env: {}, lookup: lookupTo('93.184.216.34', '169.254.169.254') })),
    ).toBe('blocked_host');
  });
  it('rejects IP literals without a lookup', async () => {
    const lookup = async () => {
      throw new Error('should not be called');
    };
    expect(await code(resolvePinnedHost('127.0.0.1', { env: {}, lookup }))).toBe('blocked_host');
    expect(await code(resolvePinnedHost('::1', { env: {}, lookup }))).toBe('blocked_host');
  });
  it('rejects our own Supabase host', async () => {
    const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://abcd1234.supabase.co' };
    expect(isOwnSupabaseHost('abcd1234.supabase.co', env)).toBe(true);
    expect(isOwnSupabaseHost('db.abcd1234.supabase.co', env)).toBe(true);
    expect(isOwnSupabaseHost('other.supabase.co', env)).toBe(false);
    expect(await code(resolvePinnedHost('db.abcd1234.supabase.co', { env, lookup: lookupTo('8.8.8.8') }))).toBe(
      'blocked_host',
    );
  });
  it('reports DNS failure as unresolvable', async () => {
    const lookup = async () => {
      throw new Error('ENOTFOUND');
    };
    expect(await code(resolvePinnedHost('nope.example.com', { env: {}, lookup }))).toBe('unresolvable');
  });
  it('allows private hosts only with the dev flag, and never on Vercel', async () => {
    const lookup = lookupTo('127.0.0.1');
    const dev = { NOESIS_ALLOW_PRIVATE_DATASOURCES: '1' };
    expect((await resolvePinnedHost('localhost', { env: dev, lookup })).address).toBe('127.0.0.1');
    expect(await code(resolvePinnedHost('localhost', { env: { ...dev, VERCEL_ENV: 'preview' }, lookup }))).toBe(
      'blocked_host',
    );
  });
});

describe('assertHostAllowed', () => {
  it('tolerates DNS failures but not blocked hosts', async () => {
    const fail = async () => {
      throw new Error('x');
    };
    await expect(assertHostAllowed('nope.example.com', { env: {}, lookup: fail })).resolves.toBeUndefined();
    expect(await code(assertHostAllowed('10.0.0.1', { env: {} }))).toBe('blocked_host');
  });
});

describe('own Supabase pooler', () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://abcd1234.supabase.co' };
  it('matches the pooler host only with our project ref in the username', () => {
    expect(isOwnSupabasePooler('aws-0-ap-southeast-2.pooler.supabase.com', 'postgres.abcd1234', env)).toBe(true);
    expect(isOwnSupabasePooler('aws-0-ap-southeast-2.pooler.supabase.com', 'postgres.ABCD1234', env)).toBe(true);
    expect(isOwnSupabasePooler('aws-0-ap-southeast-2.pooler.supabase.com', 'postgres.zzzz9999', env)).toBe(false);
    expect(isOwnSupabasePooler('aws-0-ap-southeast-2.pooler.supabase.com', 'postgres', env)).toBe(false);
    expect(isOwnSupabasePooler('db.example.com', 'postgres.abcd1234', env)).toBe(false);
    expect(isOwnSupabasePooler('x.pooler.supabase.com', 'postgres.abcd1234', {})).toBe(false);
  });
  it('is rejected by resolvePinnedHost', async () => {
    const lookup = async () => [{ address: '8.8.8.8', family: 4 as const }];
    expect(
      await code(resolvePinnedHost('aws-0-x.pooler.supabase.com', { env, lookup, user: 'postgres.abcd1234' })),
    ).toBe('blocked_host');
    expect(
      (await resolvePinnedHost('aws-0-x.pooler.supabase.com', { env, lookup, user: 'postgres.other' })).address,
    ).toBe('8.8.8.8');
  });
});
