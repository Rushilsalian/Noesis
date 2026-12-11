import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  getAllowedReturnOrigins,
  getAuthPepper,
  getRequiredCookieDomain,
  resolveSessionCookieOptions,
  SESSION_TTL_MS,
} from './config';
import { verifyStateChangingOrigin } from './csrf';
import {
  authenticateCliSession,
  createCliSession,
  getSessionByToken,
  requestSignInCode,
  revokeAllUserSessions,
  revokeSessionByToken,
  verifyOneClickLink,
  verifySignInCode,
  type AuthDeps,
} from './service';

const TEST_PEPPER = 'a'.repeat(64);
const TEST_ENV = {
  NOESIS_AUTH_PEPPER: TEST_PEPPER,
  NOESIS_COOKIE_DOMAIN: '.noesis.test',
  VERCEL_ENV: 'preview',
};

interface Row {
  [key: string]: unknown;
}

function makeFakeAuthDb(initialUsers: Row[] = [], getNow: () => Date = () => new Date()) {
  const tables: Record<string, Row[]> = {
    noesis_users: [...initialUsers],
    noesis_auth_codes: [],
    noesis_sessions: [],
  };
  let seq = 1;
  const nextId = () => `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

  function from(table: string) {
    const rows = tables[table] ?? [];
    const filters: Array<(r: Row) => boolean> = [];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitN = Infinity;
    let mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let patch: Row = {};
    let insertPayload: Row | null = null;
    let countHead = false;

    const applyFilters = (list: Row[]) => list.filter((r) => filters.every((f) => f(r)));

    const execute = async () => {
      if (mode === 'insert' && insertPayload) {
        const newRow: Row = {
          id: nextId(),
          created_at: getNow().toISOString(),
          attempts: 0,
          consumed_at: null,
          revoked_at: null,
          disabled_at: null,
          is_platform_admin: false,
          name: null,
          email_verified_at: null,
          ...insertPayload,
        };
        rows.push(newRow);
        return { data: newRow, error: null, count: 1 };
      }
      if (mode === 'update') {
        const matched = applyFilters(rows);
        for (const r of matched) Object.assign(r, patch);
        return { data: matched[0] ?? null, error: null, count: matched.length };
      }
      if (mode === 'delete') {
        const matched = new Set(applyFilters(rows));
        tables[table] = rows.filter((r) => !matched.has(r));
        return { data: null, error: null, count: matched.size };
      }
      let out = applyFilters(rows);
      if (orderCol) {
        const c = orderCol;
        out = [...out].sort((a, b) => {
          const av = String(a[c] ?? '');
          const bv = String(b[c] ?? '');
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      const total = out.length;
      if (Number.isFinite(limitN)) out = out.slice(0, limitN);
      if (countHead) return { data: null, error: null, count: total };
      return { data: out, error: null, count: total };
    };

    const chain: Record<string, unknown> = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) countHead = true;
        return chain;
      },
      insert(payload: Row) {
        mode = 'insert';
        insertPayload = payload;
        return chain;
      },
      update(p: Row) {
        mode = 'update';
        patch = p;
        return chain;
      },
      delete() {
        mode = 'delete';
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => String(r[col] ?? '').toLowerCase() === String(val ?? '').toLowerCase() || r[col] === val);
        return chain;
      },
      is(col: string, val: unknown) {
        filters.push((r) => (r[col] ?? null) === val);
        return chain;
      },
      gt(col: string, val: string) {
        filters.push((r) => String(r[col] ?? '') > val);
        return chain;
      },
      gte(col: string, val: string) {
        filters.push((r) => String(r[col] ?? '') >= val);
        return chain;
      },
      lt(col: string, val: number) {
        filters.push((r) => Number(r[col] ?? 0) < val);
        return chain;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return chain;
      },
      limit(n: number) {
        limitN = n;
        return chain;
      },
      async single() {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] : res.data;
        return first ? { data: first, error: null } : { data: null, error: { message: 'not found' } };
      },
      async maybeSingle() {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: first, error: null };
      },
      then(resolve: (v: unknown) => void, reject?: (e: unknown) => void) {
        return execute().then(resolve, reject);
      },
    };
    return chain;
  }

  return { db: { from } as unknown as NonNullable<AuthDeps['db']>, tables };
}

describe('@noesis/auth config', () => {
  it('fails clearly naming missing runtime env variables', () => {
    expect(() => getAuthPepper({})).toThrow('NOESIS_AUTH_PEPPER');
    expect(() => getAuthPepper({ NOESIS_AUTH_PEPPER: 'short' })).toThrow('NOESIS_AUTH_PEPPER');
    expect(() => getRequiredCookieDomain({})).toThrow('NOESIS_COOKIE_DOMAIN');
    expect(() =>
      resolveSessionCookieOptions('https://app.noesis.example', { VERCEL_ENV: 'preview' }),
    ).toThrow('NOESIS_COOKIE_DOMAIN');
  });

  it('sets HttpOnly, Secure, SameSite=Lax and Domain on NOESIS_COOKIE_DOMAIN, or host-only on .vercel.app', () => {
    const opts = resolveSessionCookieOptions('https://app.noesis.test/sign-in', TEST_ENV);
    expect(opts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      domain: '.noesis.test',
    });

    const vercelOpts = resolveSessionCookieOptions('https://noesis-web-six.vercel.app/api/auth/verify', {
      VERCEL_ENV: 'production',
    });
    expect(vercelOpts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
  });
});

describe('@noesis/auth allowed return origins', () => {
  it('includes the Lineage app origin so sign-in can return there', () => {
    const origins = getAllowedReturnOrigins({
      NEXT_PUBLIC_WEB_APP_URL: 'https://app.usenoesis.dev',
      NEXT_PUBLIC_ATLAS_APP_URL: 'https://atlas.usenoesis.dev',
      NEXT_PUBLIC_LINEAGE_APP_URL: 'https://lineage.usenoesis.dev/some/path',
    });
    expect(origins).toContain('https://lineage.usenoesis.dev');
    expect(origins).toEqual([
      'https://app.usenoesis.dev',
      'https://atlas.usenoesis.dev',
      'https://lineage.usenoesis.dev',
    ]);
  });

  it('ignores an unset or invalid Lineage URL and never adds other origins', () => {
    expect(getAllowedReturnOrigins({})).toEqual([]);
    expect(getAllowedReturnOrigins({ NEXT_PUBLIC_LINEAGE_APP_URL: 'not a url' })).toEqual([]);
  });
});

describe('@noesis/auth flow', () => {
  it('handles code expiry, single use, 5-attempt lockout, resend cooldown, and zero enumeration', async () => {
    let nowMs = Date.UTC(2026, 11, 7, 10, 0, 0);
    const { db, tables } = makeFakeAuthDb(
      [{ id: '11111111-1111-4111-8111-111111111111', email: 'existing@example.com', is_platform_admin: false, disabled_at: null }],
      () => new Date(nowMs),
    );
    const sent: Array<{ subject: string; text: string }> = [];
    const deps: AuthDeps = {
      db,
      now: () => new Date(nowMs),
      env: TEST_ENV,
      sendMail: async (m) => {
        sent.push({ subject: m.subject, text: m.text });
      },
    };

    const rExisting = await requestSignInCode(
      { email: 'existing@example.com', origin: 'https://app.noesis.test', ip: '1.2.3.4' },
      deps,
    );
    const rNew = await requestSignInCode(
      { email: 'brandnew@example.com', origin: 'https://app.noesis.test', ip: '1.2.3.5' },
      deps,
    );
    expect(rExisting).toEqual(rNew);
    expect(rExisting.ok).toBe(true);

    // 60 s resend cooldown
    nowMs += 30_000;
    const rCooldown = await requestSignInCode(
      { email: 'existing@example.com', origin: 'https://app.noesis.test', ip: '1.2.3.4' },
      deps,
    );
    expect(rCooldown.ok).toBe(false);
    if (!rCooldown.ok) expect(rCooldown.status).toBe(429);

    // Wait past cooldown and extract code from sent[0]
    const codeMatch = sent[0]?.subject.match(/(\d{6})/);
    expect(codeMatch).not.toBeNull();
    const realCode = codeMatch![1]!;
    const wrongCode = realCode === '000000' ? '111111' : '000000';

    // 5 wrong attempts lock out the code
    for (let i = 0; i < 5; i++) {
      const bad = await verifySignInCode(
        { email: 'existing@example.com', code: wrongCode, ip: '1.2.3.4', userAgent: 'UA' },
        deps,
      );
      expect(bad.ok).toBe(false);
    }
    const locked = await verifySignInCode(
      { email: 'existing@example.com', code: realCode, ip: '1.2.3.4', userAgent: 'UA' },
      deps,
    );
    expect(locked.ok).toBe(false);

    // Request a fresh code, verify expiry after 11 minutes
    nowMs += 61_000;
    const rFresh = await requestSignInCode(
      { email: 'existing@example.com', origin: 'https://app.noesis.test', ip: '1.2.3.4' },
      deps,
    );
    expect(rFresh.ok).toBe(true);
    const freshCode = sent[sent.length - 1]!.subject.match(/(\d{6})/)![1]!;

    nowMs += 11 * 60_000;
    const expired = await verifySignInCode(
      { email: 'existing@example.com', code: freshCode, ip: '1.2.3.4', userAgent: 'UA' },
      deps,
    );
    expect(expired.ok).toBe(false);

    // Request again, verify success + single use + session rotation + sign out everywhere
    nowMs += 61_000;
    await requestSignInCode(
      { email: 'existing@example.com', origin: 'https://app.noesis.test', ip: '1.2.3.4' },
      deps,
    );
    const validCode = sent[sent.length - 1]!.subject.match(/(\d{6})/)![1]!;
    const ok1 = await verifySignInCode(
      { email: 'existing@example.com', code: validCode, ip: '1.2.3.4', userAgent: 'UA' },
      deps,
    );
    expect(ok1.ok).toBe(true);
    if (!ok1.ok) return;

    // Replay same code fails
    const replay = await verifySignInCode(
      { email: 'existing@example.com', code: validCode, ip: '1.2.3.4', userAgent: 'UA' },
      deps,
    );
    expect(replay.ok).toBe(false);

    // Sliding refresh after 2 hours
    nowMs += 2 * 60 * 60_000;
    const lookup = await getSessionByToken(ok1.data.sessionToken, deps);
    expect(lookup?.refreshed).toBe(true);
    expect(new Date(lookup!.expiresAt).getTime()).toBe(nowMs + SESSION_TTL_MS);

    // One-click link rotates previous session
    nowMs += 61_000;
    await requestSignInCode(
      { email: 'existing@example.com', origin: 'https://app.noesis.test', ip: '1.2.3.4' },
      deps,
    );
    const urlMatch = sent[sent.length - 1]!.text.match(/token=([^\s&]+)/);
    const linkToken = decodeURIComponent(urlMatch![1]!);
    const ok2 = await verifyOneClickLink(
      { token: linkToken, ip: '1.2.3.4', userAgent: 'UA', previousSessionToken: ok1.data.sessionToken },
      deps,
    );
    expect(ok2.ok).toBe(true);
    expect(await getSessionByToken(ok1.data.sessionToken, deps)).toBeNull();
    if (!ok2.ok) return;
    expect(await getSessionByToken(ok2.data.sessionToken, deps)).not.toBeNull();

    // CLI session + sign out everywhere revokes all sessions
    const cli = await createCliSession(
      { userId: ok2.data.user.id, name: 'CLI', rawToken: 'nlc_' + 'x'.repeat(32), scopes: ['lineage:share'] },
      deps,
    );
    expect(cli).not.toBeNull();
    expect(await authenticateCliSession('nlc_' + 'x'.repeat(32), 'lineage:share', deps)).not.toBeNull();

    await revokeAllUserSessions(ok2.data.user.id, deps);
    expect(await getSessionByToken(ok2.data.sessionToken, deps)).toBeNull();
    expect(await authenticateCliSession('nlc_' + 'x'.repeat(32), 'lineage:share', deps)).toBeNull();

    // Also verify single-session revoke works
    const activeCount = (tables.noesis_sessions ?? []).filter((s) => s.revoked_at === null).length;
    expect(activeCount).toBe(0);
    await revokeSessionByToken('nonexistent-token', deps);
  });

  it('rejects cross-origin and null-origin state-changing requests', () => {
    expect(
      verifyStateChangingOrigin(
        new Request('https://app.noesis.test/api/auth/verify', {
          method: 'POST',
          headers: { origin: 'https://app.noesis.test' },
        }),
      ),
    ).toBe(true);
    expect(
      verifyStateChangingOrigin(
        new Request('https://app.noesis.test/api/auth/verify', {
          method: 'POST',
          headers: { origin: 'https://evil.test' },
        }),
      ),
    ).toBe(false);
    expect(
      verifyStateChangingOrigin(
        new Request('https://app.noesis.test/api/auth/verify', {
          method: 'POST',
          headers: { origin: 'null' },
        }),
      ),
    ).toBe(false);
    expect(
      verifyStateChangingOrigin(
        new Request('https://app.noesis.test/api/auth/verify', {
          method: 'POST',
          headers: { 'sec-fetch-site': 'cross-site' },
        }),
      ),
    ).toBe(false);
  });
});
