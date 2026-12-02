import { createHmac, generateKeyPairSync } from 'node:crypto';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { loadSigningKeys, newJti, signEmbedToken, verifyEmbedToken, embedIssuer, type UnsignedClaims } from './jwt';

const b64 = (n: number, fill: number) => Buffer.alloc(n, fill).toString('base64');
const ENV = {
  NOESIS_EMBED_SIGNING_KEY: `v2:${b64(32, 7)}`,
  NOESIS_EMBED_SIGNING_KEY_PREVIOUS: `v1:${b64(32, 3)}`,
  VERCEL_ENV: 'production',
};
const keys = loadSigningKeys(ENV);
const ISS = embedIssuer(ENV);
const AUD = '33333333-3333-4333-8333-333333333333';
const claims: UnsignedClaims = {
  v: 1,
  aud: AUD,
  sub: 'anon',
  ws: '22222222-2222-4222-8222-222222222222',
  akid: '44444444-4444-4444-8444-444444444444',
  tenant_value: 'acme',
  allowed_filters: [],
};
const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const opts = { issuer: ISS, nowMs: NOW };

const sign = (over: Partial<UnsignedClaims> = {}, ttl = 600, at = NOW) =>
  signEmbedToken({ ...claims, ...over }, ttl, keys, { issuer: ISS, nowMs: at });

/** Hand-built token with a chosen header, payload and secret (for forgery cases). */
function forge(header: object, payload: object, secret: Buffer | string): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = `${enc(header)}.${enc(payload)}`;
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
const fullPayload = (over: Record<string, unknown> = {}) => {
  const iat = Math.floor(NOW / 1000);
  return { ...claims, iss: ISS, iat, nbf: iat, exp: iat + 600, jti: 'A'.repeat(22), ...over };
};

describe('loadSigningKeys / issuer', () => {
  it('parses current and previous', () => {
    expect(keys.current.kid).toBe('v2');
    expect(keys.previous?.kid).toBe('v1');
  });
  it.each([
    [{}],
    [{ NOESIS_EMBED_SIGNING_KEY: 'v1:AAAA' }],
    [{ NOESIS_EMBED_SIGNING_KEY: 'nope' }],
    [{ NOESIS_EMBED_SIGNING_KEY: `v1:${b64(32, 1)}`, NOESIS_EMBED_SIGNING_KEY_PREVIOUS: `v1:${b64(32, 2)}` }],
  ])('rejects a bad configuration %#', (env) => {
    expect(() => loadSigningKeys(env)).toThrow();
  });
  it('binds the environment into iss', () => {
    expect(embedIssuer({ VERCEL_ENV: 'preview' })).toBe('noesis:embed:preview');
    expect(embedIssuer({})).toBe('noesis:embed:development');
  });
  it('jti is 22 base62 characters and unique', () => {
    const a = newJti();
    expect(a).toMatch(/^[A-Za-z0-9]{22}$/);
    expect(newJti()).not.toBe(a);
  });
});

describe('verifyEmbedToken', () => {
  it('accepts a token it signed, with the exact claims', async () => {
    const { token } = await sign();
    const r = await verifyEmbedToken(token, keys, { ...opts, audience: AUD });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.claims).toMatchObject({ v: 1, iss: ISS, aud: AUD, sub: 'anon', tenant_value: 'acme' });
      expect(r.claims.exp - r.claims.iat).toBe(600);
      expect(r.claims.nbf).toBe(r.claims.iat);
    }
  });

  it('signs with the current kid and the header is pinned', async () => {
    const { token } = await sign();
    const header = JSON.parse(Buffer.from(token.split('.')[0]!, 'base64url').toString());
    expect(header).toEqual({ alg: 'HS256', typ: 'JWT', kid: 'v2' });
  });

  it('rejects a forged signature', async () => {
    const { token } = await sign();
    const parts = token.split('.');
    const forged = `${parts[0]}.${parts[1]}.${Buffer.from('x'.repeat(32)).toString('base64url')}`;
    expect(await verifyEmbedToken(forged, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a payload swapped under a valid signature (tenant tampering)', async () => {
    const { token } = await sign();
    const [h, , s] = token.split('.');
    const evil = Buffer.from(JSON.stringify(fullPayload({ tenant_value: 'globex' }))).toString('base64url');
    expect(await verifyEmbedToken(`${h}.${evil}.${s}`, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a token signed with another secret', async () => {
    const t = forge({ alg: 'HS256', typ: 'JWT', kid: 'v2' }, fullPayload(), Buffer.alloc(32, 9));
    expect((await verifyEmbedToken(t, keys, opts)).ok).toBe(false);
  });

  it('rejects alg none', async () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const t = `${enc({ alg: 'none', typ: 'JWT', kid: 'v2' })}.${enc(fullPayload())}.`;
    expect(await verifyEmbedToken(t, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects HS384 and HS512 with the right secret', async () => {
    for (const alg of ['HS384', 'HS512'] as const) {
      const t = await new SignJWT(fullPayload())
        .setProtectedHeader({ alg, typ: 'JWT', kid: 'v2' })
        .sign(keys.current.secret);
      expect((await verifyEmbedToken(t, keys, opts)).ok).toBe(false);
    }
  });

  it('rejects RS256 and the public-key-as-HMAC-secret confusion', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const rs = await new SignJWT(fullPayload()).setProtectedHeader({ alg: 'RS256', typ: 'JWT', kid: 'v2' }).sign(privateKey);
    expect((await verifyEmbedToken(rs, keys, opts)).ok).toBe(false);
    const pem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
    const confused = forge({ alg: 'HS256', typ: 'JWT', kid: 'v2' }, fullPayload(), pem);
    expect((await verifyEmbedToken(confused, keys, opts)).ok).toBe(false);
  });

  it('rejects an unknown kid and a missing kid', async () => {
    const secret = keys.current.secret;
    const buf = Buffer.from(secret);
    expect((await verifyEmbedToken(forge({ alg: 'HS256', typ: 'JWT', kid: 'v9' }, fullPayload(), buf), keys, opts)).ok).toBe(false);
    expect((await verifyEmbedToken(forge({ alg: 'HS256', typ: 'JWT' }, fullPayload(), buf), keys, opts)).ok).toBe(false);
  });

  it('accepts the previous key during rotation, and rejects it once removed', async () => {
    const old = loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: ENV.NOESIS_EMBED_SIGNING_KEY_PREVIOUS });
    const { token } = await signEmbedToken(claims, 600, old, { issuer: ISS, nowMs: NOW });
    expect((await verifyEmbedToken(token, keys, opts)).ok).toBe(true);
    const rotatedOut = loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: ENV.NOESIS_EMBED_SIGNING_KEY });
    expect(await verifyEmbedToken(token, rotatedOut, opts)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a wrong issuer (preview token on production)', async () => {
    const { token } = await signEmbedToken(claims, 600, keys, { issuer: 'noesis:embed:preview', nowMs: NOW });
    expect(await verifyEmbedToken(token, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a wrong audience', async () => {
    const { token } = await sign();
    const r = await verifyEmbedToken(token, keys, { ...opts, audience: '99999999-9999-4999-8999-999999999999' });
    expect(r).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reports expired only after the signature passes, within 30 s tolerance', async () => {
    const { token } = await sign({}, 60);
    // 60 s ttl + 29 s: still inside the clock tolerance.
    expect((await verifyEmbedToken(token, keys, { ...opts, nowMs: NOW + 89_000 })).ok).toBe(true);
    expect(await verifyEmbedToken(token, keys, { ...opts, nowMs: NOW + 95_000 })).toMatchObject({ ok: false, reason: 'expired' });
    // An expired token with a bad signature is just invalid (no signature oracle).
    const parts = token.split('.');
    const bad = `${parts[0]}.${parts[1]}.${Buffer.from('y'.repeat(32)).toString('base64url')}`;
    expect(await verifyEmbedToken(bad, keys, { ...opts, nowMs: NOW + 95_000 })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects nbf / iat in the future beyond tolerance, accepts within it', async () => {
    const { token } = await sign({}, 600, NOW + 120_000);
    expect(await verifyEmbedToken(token, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
    const near = await sign({}, 600, NOW + 20_000);
    expect((await verifyEmbedToken(near.token, keys, opts)).ok).toBe(true);
  });

  it('rejects a lifetime over 900 s even when correctly signed', async () => {
    const iat = Math.floor(NOW / 1000);
    const t = forge(
      { alg: 'HS256', typ: 'JWT', kid: 'v2' },
      fullPayload({ exp: iat + 901 }),
      Buffer.from(keys.current.secret),
    );
    expect(await verifyEmbedToken(t, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects unknown claims, a bad sub and nbf != iat', async () => {
    const secret = Buffer.from(keys.current.secret);
    const h = { alg: 'HS256', typ: 'JWT', kid: 'v2' };
    for (const over of [{ role: 'admin' }, { sub: 'someone' }, { nbf: Math.floor(NOW / 1000) - 5 }]) {
      expect((await verifyEmbedToken(forge(h, fullPayload(over), secret), keys, opts)).ok).toBe(false);
    }
  });

  it('rejects oversize and malformed tokens', async () => {
    expect((await verifyEmbedToken('a'.repeat(5000), keys, opts)).ok).toBe(false);
    for (const t of ['', 'abc', 'a.b', 'a.b.c.d', '...']) {
      expect(await verifyEmbedToken(t, keys, opts)).toEqual({ ok: false, reason: 'invalid' });
    }
  });

  it('sign refuses a lifetime over 900 s', async () => {
    await expect(sign({}, 901)).rejects.toThrow();
  });

  it('keeps integer and fixed_filters through the round trip', async () => {
    const { token } = await sign({ tenant_value: 42, fixed_filters: { region: 'West' }, sub: 'u:abc' });
    const r = await verifyEmbedToken(token, keys, opts);
    expect(r.ok && r.claims.tenant_value).toBe(42);
    expect(r.ok && r.claims.fixed_filters).toEqual({ region: 'West' });
  });
});
