import { createServiceSupabase } from '@noesis/db/service';
import { sendMail, signInCodeEmail, type SendMailFn } from '@noesis/mail';
import { isPlausibleEmail, isValidOtpCode, safeSiblingNext } from '@noesis/shared';
import {
  CLI_SESSION_TTL_DAYS,
  CODE_TTL_MS,
  EMAIL_RATE_MAX,
  EMAIL_RATE_WINDOW_MS,
  getAllowedReturnOrigins,
  getAuthPepper,
  IP_RATE_MAX,
  IP_RATE_WINDOW_MS,
  MAX_CODE_ATTEMPTS,
  RESEND_COOLDOWN_MS,
  SESSION_TOUCH_INTERVAL_MS,
  SESSION_TTL_MS,
} from './config';
import {
  constantTimeEqualHex,
  generateOpaqueToken,
  generateSixDigitCode,
  hashAuthCode,
  hashIp,
  hashToken,
} from './crypto';
import type { AuthUser, SessionLookupResult } from './types';

export type AuthDb = ReturnType<typeof createServiceSupabase>;

export interface AuthDeps {
  readonly db?: AuthDb;
  readonly now?: () => Date;
  readonly sendMail?: SendMailFn;
  readonly env?: Record<string, string | undefined>;
}

export type AuthActionResult<T> =
  | { readonly ok: true; readonly status: number; readonly data: T }
  | {
      readonly ok: false;
      readonly status: number;
      readonly code: string;
      readonly message: string;
      readonly retryAfterS?: number;
    };

function resolveDb(deps?: AuthDeps): AuthDb {
  return deps?.db ?? createServiceSupabase();
}

function resolveNow(deps?: AuthDeps): Date {
  return deps?.now ? deps.now() : new Date();
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function requestSignInCode(
  input: {
    readonly email: string;
    readonly next?: string | null;
    readonly origin: string;
    readonly ip: string;
  },
  deps?: AuthDeps,
): Promise<AuthActionResult<{ readonly message: string }>> {
  const email = normalizeEmail(input.email);
  if (!isPlausibleEmail(email)) {
    return { ok: false, status: 400, code: 'validation_failed', message: 'Enter a valid email address.' };
  }

  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowMs = now.getTime();
  const ipHash = hashIp(input.ip, pepper);

  // Per-IP rate limit backed by Postgres
  const ipSince = new Date(nowMs - IP_RATE_WINDOW_MS).toISOString();
  const ipRes = await db
    .from('noesis_auth_codes')
    .select('id', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .gte('created_at', ipSince);
  if (ipRes.error) {
    return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
  }
  if ((ipRes.count ?? 0) >= IP_RATE_MAX) {
    return {
      ok: false,
      status: 429,
      code: 'rate_limited',
      message: 'Too many requests. Try again shortly.',
      retryAfterS: Math.ceil(IP_RATE_WINDOW_MS / 1000),
    };
  }

  // Per-email cooldown (60 s) + window rate limit
  const emailSince = new Date(nowMs - EMAIL_RATE_WINDOW_MS).toISOString();
  const recentRes = await db
    .from('noesis_auth_codes')
    .select('id, created_at')
    .eq('email', email)
    .gte('created_at', emailSince)
    .order('created_at', { ascending: false })
    .limit(EMAIL_RATE_MAX + 1);
  if (recentRes.error) {
    return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
  }
  const recentRows = recentRes.data ?? [];
  if (recentRows.length >= EMAIL_RATE_MAX) {
    return {
      ok: false,
      status: 429,
      code: 'rate_limited',
      message: 'Too many sign-in codes requested. Try again later.',
      retryAfterS: Math.ceil(EMAIL_RATE_WINDOW_MS / 1000),
    };
  }
  const latest = recentRows[0];
  if (latest) {
    const elapsed = nowMs - new Date(latest.created_at).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitS = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000));
      return {
        ok: false,
        status: 429,
        code: 'rate_limited',
        message: `Please wait ${waitS}s before requesting another code.`,
        retryAfterS: waitS,
      };
    }
  }

  const code = generateSixDigitCode();
  const linkToken = generateOpaqueToken(32);
  const codeHash = hashAuthCode(email, code, pepper);
  const linkTokenHash = hashToken(linkToken, pepper);
  const expiresAt = new Date(nowMs + CODE_TTL_MS).toISOString();

  const ins = await db
    .from('noesis_auth_codes')
    .insert({
      email,
      code_hash: codeHash,
      link_token_hash: linkTokenHash,
      purpose: 'sign_in',
      expires_at: expiresAt,
      ip_hash: ipHash,
    })
    .select('id')
    .single();
  if (ins.error || !ins.data) {
    return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
  }

  const safeTarget = safeSiblingNext(input.next, '/app', {
    cookieDomain: env.NOESIS_COOKIE_DOMAIN,
    allowedOrigins: getAllowedReturnOrigins(env),
  });
  const baseOrigin = input.origin.replace(/\/+$/, '');
  const signInUrl = `${baseOrigin}/auth/verify?token=${encodeURIComponent(linkToken)}&next=${encodeURIComponent(safeTarget)}`;
  const emailContent = signInCodeEmail({
    code,
    signInUrl,
    expiresMinutes: Math.round(CODE_TTL_MS / 60_000),
  });

  const sendFn = deps?.sendMail ?? sendMail;
  try {
    await sendFn({
      to: email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
    });
  } catch (err) {
    await db.from('noesis_auth_codes').delete().eq('id', ins.data.id);
    const msg = err instanceof Error && err.message.includes('NOESIS_SMTP_') ? err.message : 'Unable to send sign-in email.';
    return { ok: false, status: 503, code: 'email_unconfigured', message: msg };
  }

  // Identical response regardless of whether an account already existed
  return {
    ok: true,
    status: 200,
    data: { message: 'If that email can receive mail, a 6-digit sign-in code is on the way.' },
  };
}

export async function issueSessionForEmail(
  input: {
    readonly email: string;
    readonly ip: string;
    readonly userAgent: string | null;
    readonly previousSessionToken?: string | null | undefined;
  },
  deps?: AuthDeps,
): Promise<AuthActionResult<{ readonly user: AuthUser; readonly sessionToken: string; readonly expiresAt: string }>> {
  const email = normalizeEmail(input.email);
  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowIso = now.toISOString();

  // Upsert user by email (creates on first sign-in, preserves existing migrated UUID)
  const existingRes = await db
    .from('noesis_users')
    .select('id, email, name, is_platform_admin, email_verified_at, disabled_at')
    .eq('email', email)
    .maybeSingle();
  if (existingRes.error) {
    return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
  }

  let userRow = existingRes.data;
  if (userRow?.disabled_at) {
    return { ok: false, status: 403, code: 'forbidden', message: 'This account is disabled.' };
  }

  if (!userRow) {
    const insUser = await db
      .from('noesis_users')
      .insert({
        email,
        email_verified_at: nowIso,
        last_sign_in_at: nowIso,
      })
      .select('id, email, name, is_platform_admin, email_verified_at, disabled_at')
      .single();
    if (insUser.error || !insUser.data) {
      // Handle concurrent sign-in insert race
      const retry = await db
        .from('noesis_users')
        .select('id, email, name, is_platform_admin, email_verified_at, disabled_at')
        .eq('email', email)
        .maybeSingle();
      if (retry.error || !retry.data || retry.data.disabled_at) {
        return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
      }
      userRow = retry.data;
    } else {
      userRow = insUser.data;
    }
  } else {
    await db
      .from('noesis_users')
      .update({
        email_verified_at: userRow.email_verified_at ?? nowIso,
        last_sign_in_at: nowIso,
      })
      .eq('id', userRow.id);
  }

  // Rotate any previous web session cookie token on sign-in
  if (input.previousSessionToken) {
    await db
      .from('noesis_sessions')
      .update({ revoked_at: nowIso })
      .eq('token_hash', hashToken(input.previousSessionToken, pepper))
      .is('revoked_at', null);
  }

  const sessionToken = generateOpaqueToken(32);
  const tokenHash = hashToken(sessionToken, pepper);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  const sesRes = await db
    .from('noesis_sessions')
    .insert({
      user_id: userRow.id,
      token_hash: tokenHash,
      purpose: 'web',
      scopes: [],
      last_seen_at: nowIso,
      expires_at: expiresAt,
      ip_hash: hashIp(input.ip, pepper),
      user_agent: input.userAgent,
    })
    .select('id')
    .single();

  if (sesRes.error || !sesRes.data) {
    return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
  }

  return {
    ok: true,
    status: 200,
    data: {
      user: {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        isPlatformAdmin: userRow.is_platform_admin,
        sessionId: sesRes.data.id,
      },
      sessionToken,
      expiresAt,
    },
  };
}

export async function verifySignInCode(
  input: {
    readonly email: string;
    readonly code: string;
    readonly ip: string;
    readonly userAgent: string | null;
    readonly previousSessionToken?: string | null;
  },
  deps?: AuthDeps,
): Promise<AuthActionResult<{ readonly user: AuthUser; readonly sessionToken: string; readonly expiresAt: string }>> {
  const email = normalizeEmail(input.email);
  const code = input.code.trim();
  if (!isPlausibleEmail(email) || !isValidOtpCode(code)) {
    return { ok: false, status: 400, code: 'invalid_code', message: 'That code is invalid or expired.' };
  }

  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowIso = now.toISOString();

  const { data: row, error } = await db
    .from('noesis_auth_codes')
    .select('id, code_hash, attempts, expires_at, consumed_at')
    .eq('email', email)
    .eq('purpose', 'sign_in')
    .is('consumed_at', null)
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, code: 'internal', message: 'Something went wrong.' };
  }
  if (!row || row.attempts >= MAX_CODE_ATTEMPTS) {
    return { ok: false, status: 400, code: 'invalid_code', message: 'That code is invalid or expired.' };
  }

  const candidateHash = hashAuthCode(email, code, pepper);
  if (!constantTimeEqualHex(candidateHash, row.code_hash)) {
    const nextAttempts = row.attempts + 1;
    await db
      .from('noesis_auth_codes')
      .update({
        attempts: nextAttempts,
        ...(nextAttempts >= MAX_CODE_ATTEMPTS ? { consumed_at: nowIso } : {}),
      })
      .eq('id', row.id)
      .eq('attempts', row.attempts);
    return { ok: false, status: 400, code: 'invalid_code', message: 'That code is invalid or expired.' };
  }

  // Atomic single-use claim
  const claimed = await db
    .from('noesis_auth_codes')
    .update({ consumed_at: nowIso })
    .eq('id', row.id)
    .is('consumed_at', null)
    .lt('attempts', MAX_CODE_ATTEMPTS)
    .gt('expires_at', nowIso)
    .select('id')
    .maybeSingle();

  if (claimed.error || !claimed.data) {
    return { ok: false, status: 400, code: 'invalid_code', message: 'That code is invalid or expired.' };
  }

  return issueSessionForEmail(
    {
      email,
      ip: input.ip,
      userAgent: input.userAgent,
      previousSessionToken: input.previousSessionToken,
    },
    deps,
  );
}

export async function verifyOneClickLink(
  input: {
    readonly token: string;
    readonly ip: string;
    readonly userAgent: string | null;
    readonly previousSessionToken?: string | null | undefined;
  },
  deps?: AuthDeps,
): Promise<AuthActionResult<{ readonly user: AuthUser; readonly sessionToken: string; readonly expiresAt: string }>> {
  const token = input.token.trim();
  if (token.length < 20) {
    return { ok: false, status: 400, code: 'invalid_code', message: 'That sign-in link is invalid or has expired.' };
  }

  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowIso = now.toISOString();
  const tokenHash = hashToken(token, pepper);

  const claimed = await db
    .from('noesis_auth_codes')
    .update({ consumed_at: nowIso })
    .eq('link_token_hash', tokenHash)
    .eq('purpose', 'sign_in')
    .is('consumed_at', null)
    .lt('attempts', MAX_CODE_ATTEMPTS)
    .gt('expires_at', nowIso)
    .select('id, email')
    .maybeSingle();

  if (claimed.error || !claimed.data) {
    return { ok: false, status: 400, code: 'invalid_code', message: 'That sign-in link is invalid or has expired.' };
  }

  return issueSessionForEmail(
    {
      email: claimed.data.email,
      ip: input.ip,
      userAgent: input.userAgent,
      previousSessionToken: input.previousSessionToken,
    },
    deps,
  );
}

export async function getSessionByToken(
  rawToken: string | null | undefined,
  deps?: AuthDeps,
): Promise<SessionLookupResult | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const env = deps?.env ?? process.env;
  let pepper: string;
  try {
    pepper = getAuthPepper(env);
  } catch {
    return null;
  }

  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const tokenHash = hashToken(rawToken, pepper);

  const { data: ses, error } = await db
    .from('noesis_sessions')
    .select('id, user_id, expires_at, last_seen_at, revoked_at, purpose')
    .eq('token_hash', tokenHash)
    .eq('purpose', 'web')
    .is('revoked_at', null)
    .gt('expires_at', nowIso)
    .maybeSingle();

  if (error || !ses) return null;

  const { data: user, error: userErr } = await db
    .from('noesis_users')
    .select('id, email, name, is_platform_admin, disabled_at')
    .eq('id', ses.user_id)
    .maybeSingle();

  if (userErr || !user || user.disabled_at) return null;

  let expiresAt = ses.expires_at;
  let refreshed = false;
  const lastSeenMs = new Date(ses.last_seen_at).getTime();
  if (nowMs - lastSeenMs >= SESSION_TOUCH_INTERVAL_MS) {
    const nextExp = new Date(nowMs + SESSION_TTL_MS).toISOString();
    const upd = await db
      .from('noesis_sessions')
      .update({ last_seen_at: nowIso, expires_at: nextExp })
      .eq('id', ses.id)
      .is('revoked_at', null);
    if (!upd.error) {
      expiresAt = nextExp;
      refreshed = true;
    }
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isPlatformAdmin: user.is_platform_admin,
      sessionId: ses.id,
    },
    expiresAt,
    refreshed,
  };
}

export async function revokeSessionByToken(
  rawToken: string | null | undefined,
  deps?: AuthDeps,
): Promise<void> {
  if (!rawToken) return;
  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const nowIso = resolveNow(deps).toISOString();
  await db
    .from('noesis_sessions')
    .update({ revoked_at: nowIso })
    .eq('token_hash', hashToken(rawToken, pepper))
    .is('revoked_at', null);
}

export async function revokeAllUserSessions(userId: string, deps?: AuthDeps): Promise<void> {
  const db = resolveDb(deps);
  const nowIso = resolveNow(deps).toISOString();
  await db
    .from('noesis_sessions')
    .update({ revoked_at: nowIso })
    .eq('user_id', userId)
    .is('revoked_at', null);
}

export async function createCliSession(
  input: {
    readonly userId: string;
    readonly name: string;
    readonly rawToken: string;
    readonly scopes: readonly string[];
    readonly ttlDays?: number;
  },
  deps?: AuthDeps,
): Promise<{ readonly id: string; readonly expiresAt: string } | null> {
  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const ttlDays = input.ttlDays ?? CLI_SESSION_TTL_DAYS;
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await db
    .from('noesis_sessions')
    .insert({
      user_id: input.userId,
      token_hash: hashToken(input.rawToken, pepper),
      token_prefix: input.rawToken.slice(0, 8),
      purpose: 'cli',
      scopes: [...input.scopes],
      name: input.name,
      last_seen_at: now.toISOString(),
      expires_at: expiresAt,
    })
    .select('id')
    .single();

  if (error || !data) return null;
  return { id: data.id, expiresAt };
}

export async function authenticateCliSession(
  rawToken: string,
  requiredScope: string,
  deps?: AuthDeps,
): Promise<{ readonly userId: string; readonly sessionId: string } | null> {
  const env = deps?.env ?? process.env;
  const pepper = getAuthPepper(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowIso = now.toISOString();

  const { data, error } = await db
    .from('noesis_sessions')
    .select('id, user_id, scopes, expires_at, revoked_at')
    .eq('token_hash', hashToken(rawToken, pepper))
    .eq('purpose', 'cli')
    .is('revoked_at', null)
    .gt('expires_at', nowIso)
    .maybeSingle();

  if (error || !data) return null;
  if (!data.scopes.includes(requiredScope)) return null;

  await db
    .from('noesis_sessions')
    .update({ last_seen_at: nowIso })
    .eq('id', data.id);

  return { userId: data.user_id, sessionId: data.id };
}

