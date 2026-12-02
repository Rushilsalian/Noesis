import { z } from 'zod';
import { Uuid } from './common';
import { FieldName } from './datasource';
import { FilterValue } from './query';

/** Control and format characters (Unicode Cc, Cf) are never allowed in a tenant value. */
const TENANT_FORBIDDEN = /[\p{Cc}\p{Cf}]/u;

/**
 * The only shape a tenant value may take on its way to the query engine:
 * a trimmed string of 1-128 chars without control/format characters, or a safe integer.
 */
export const TenantValue = z.union([
  z
    .string()
    .min(1)
    .max(128)
    .refine((s) => s === s.trim(), { message: 'Must not have surrounding whitespace' })
    .refine((s) => !TENANT_FORBIDDEN.test(s), {
      message: 'Must not contain control or format characters',
    }),
  z.number().refine((n) => Number.isSafeInteger(n), { message: 'Must be a safe integer' }),
]);
export type TenantValue = z.infer<typeof TenantValue>;

/** `nk_` + 43 base62 characters (about 256 bits). */
export const API_KEY_REGEX = /^nk_[A-Za-z0-9]{43}$/;
export const ApiKeyPlaintext = z.string().regex(API_KEY_REGEX);
export type ApiKeyPlaintext = z.infer<typeof ApiKeyPlaintext>;

/** First 11 characters of the key: `nk_` + 8 characters. Display and secret scanning only. */
export const ApiKeyPrefix = z.string().regex(/^nk_[A-Za-z0-9]{8}$/);
export type ApiKeyPrefix = z.infer<typeof ApiKeyPrefix>;

export const ApiKeyScope = z.enum(['embed:mint']);
export type ApiKeyScope = z.infer<typeof ApiKeyScope>;

export const ApiKeyName = z.string().trim().min(1).max(80);

const IsoTimestamp = z.iso.datetime({ offset: true });

export const ApiKeySummary = z.strictObject({
  id: Uuid,
  name: ApiKeyName,
  prefix: ApiKeyPrefix,
  scopes: z.array(ApiKeyScope).min(1),
  createdAt: IsoTimestamp,
  createdBy: Uuid.nullable(),
  lastUsedAt: IsoTimestamp.nullable(),
  revokedAt: IsoTimestamp.nullable(),
});
export type ApiKeySummary = z.infer<typeof ApiKeySummary>;

export const CreateApiKeyRequest = z.strictObject({
  workspaceId: Uuid,
  name: ApiKeyName,
});
export type CreateApiKeyRequest = z.infer<typeof CreateApiKeyRequest>;

/** The plaintext is returned exactly once and is never stored or logged. */
export const CreateApiKeyResponse = z.strictObject({
  key: ApiKeySummary,
  plaintext: ApiKeyPlaintext,
});
export type CreateApiKeyResponse = z.infer<typeof CreateApiKeyResponse>;

export const MAX_EMBED_ORIGINS = 20;
export const MAX_ACTIVE_API_KEYS = 20;

const HTTPS_ORIGIN =
  /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:[0-9]{1,5})?$/;
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$/;

function validPort(origin: string): boolean {
  const m = /:([0-9]{1,5})$/.exec(origin.replace(/^https?:\/\//, ''));
  if (!m) return true;
  const port = Number(m[1]);
  return port >= 1 && port <= 65535;
}

/**
 * Exact origin: lower-case `https://host[:port]`, or `http://localhost|127.0.0.1[:port]`.
 * No path, query, trailing slash, userinfo or wildcard. Hosts are IDNA ASCII.
 */
export const EmbedOrigin = z
  .string()
  .max(255)
  .refine((s) => HTTPS_ORIGIN.test(s) || LOCAL_ORIGIN.test(s), {
    message: 'Use an exact origin such as https://app.example.com',
  })
  .refine(validPort, { message: 'Invalid port' });
export type EmbedOrigin = z.infer<typeof EmbedOrigin>;

export const CreateEmbedOriginRequest = z.strictObject({
  workspaceId: Uuid,
  origin: EmbedOrigin,
});
export type CreateEmbedOriginRequest = z.infer<typeof CreateEmbedOriginRequest>;

export const EmbedOriginSummary = z.strictObject({
  id: Uuid,
  origin: EmbedOrigin,
  createdAt: IsoTimestamp,
  createdBy: Uuid.nullable(),
});
export type EmbedOriginSummary = z.infer<typeof EmbedOriginSummary>;

export const MAX_EMBED_TOKEN_TTL_S = 900;
export const DEFAULT_EMBED_TOKEN_TTL_S = 600;
export const MAX_EMBED_TOKEN_BYTES = 4096;

const FilterIdList = z.array(FieldName).max(8);
const FixedFilters = z
  .record(FieldName, FilterValue)
  .refine((r) => Object.keys(r).length <= 8, { message: 'At most 8 fixed filters' });

export const MintTokenRequest = z
  .strictObject({
    dashboardId: Uuid,
    tenantValue: TenantValue,
    userId: z.string().min(1).max(128).optional(),
    allowedFilters: FilterIdList.optional(),
    fixedFilters: FixedFilters.optional(),
    expiresIn: z.number().int().min(60).max(MAX_EMBED_TOKEN_TTL_S).optional(),
  })
  .superRefine((r, ctx) => {
    if (r.allowedFilters && r.fixedFilters) {
      const allowed = new Set(r.allowedFilters);
      for (const key of Object.keys(r.fixedFilters)) {
        if (allowed.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: ['fixedFilters', key],
            message: 'A fixed filter must not also be in allowedFilters',
          });
        }
      }
    }
  });
export type MintTokenRequest = z.infer<typeof MintTokenRequest>;

export const MintTokenResponse = z.strictObject({
  token: z.string().max(MAX_EMBED_TOKEN_BYTES),
  expiresAt: IsoTimestamp,
  dashboardId: Uuid,
});
export type MintTokenResponse = z.infer<typeof MintTokenResponse>;

export const EmbedJwtHeader = z.strictObject({
  alg: z.literal('HS256'),
  typ: z.literal('JWT'),
  kid: z.string().regex(/^v[0-9]{1,4}$/),
});
export type EmbedJwtHeader = z.infer<typeof EmbedJwtHeader>;

export const EmbedClaims = z
  .strictObject({
    v: z.literal(1),
    iss: z.string().regex(/^noesis:embed:[a-z0-9_-]{1,32}$/),
    aud: Uuid,
    sub: z.union([z.literal('anon'), z.string().regex(/^u:.{1,128}$/s)]),
    ws: Uuid,
    akid: Uuid,
    tenant_value: TenantValue,
    allowed_filters: FilterIdList,
    fixed_filters: FixedFilters.optional(),
    iat: z.number().int().nonnegative(),
    nbf: z.number().int().nonnegative(),
    exp: z.number().int().nonnegative(),
    jti: z.string().regex(/^[A-Za-z0-9]{22}$/),
  })
  .superRefine((c, ctx) => {
    if (c.nbf !== c.iat) {
      ctx.addIssue({ code: 'custom', path: ['nbf'], message: 'nbf must equal iat' });
    }
    if (c.exp <= c.iat || c.exp - c.iat > MAX_EMBED_TOKEN_TTL_S) {
      ctx.addIssue({ code: 'custom', path: ['exp'], message: 'Invalid token lifetime' });
    }
  });
export type EmbedClaims = z.infer<typeof EmbedClaims>;
