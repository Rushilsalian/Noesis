import type { ApiErrorCode } from '@noesis/shared';

/** API error codes the embed routes can return. Type-only link to shared: no Zod at runtime. */
export const EMBED_ERROR_CODES = [
  'validation_failed',
  'unauthenticated',
  'forbidden',
  'not_found',
  'unsupported_media_type',
  'expired_token',
  'payload_too_large',
  'rate_limited',
  'unknown_field',
  'invalid_query',
  'datasource_inactive',
  'blocked_host',
  'datasource_not_read_only',
  'dataset_not_embeddable',
  'datasource_unreachable',
  'datasource_auth_failed',
  'query_failed',
  'query_timeout',
  'invalid_token',
  'origin_not_allowed',
  'internal',
] as const satisfies readonly ApiErrorCode[];

/** Codes the embed routes never return (console-only or mint-only). */
type NotEmbedReachable =
  | 'slug_taken'
  | 'workspace_limit'
  | 'authorization_pending'
  | 'access_denied'
  | 'invalid_graph'
  | 'report_limit'
  | 'version_conflict'
  | 'in_use'
  | 'publish_blocked'
  | 'invalid_api_key'
  | 'dashboard_not_published'
  | 'invalid_tenant_value'
  | 'atlas_plan_required'
  | 'plan_limit_exceeded'
  | 'billing_unconfigured'
  | 'invalid_signature'
  | 'ai_unconfigured'
  | 'ai_generation_failed'
  | 'email_unconfigured'
  | 'duplicate_utr'
  | 'consent_required'
  | 'scan_in_progress'
  | 'catalog_too_large'
  | 'datasource_type_unsupported'
  | 'parse_failed'
  | 'parse_timeout';

type Listed = (typeof EMBED_ERROR_CODES)[number];

/**
 * Compile-time drift check: a new `ApiErrorCode` fails typecheck here until it is either added to
 * EMBED_ERROR_CODES or to NotEmbedReachable.
 */
export type AssertAllClassified = [Exclude<ApiErrorCode, Listed | NotEmbedReachable>] extends [never] ? true : never;
export const ALL_CODES_CLASSIFIED: AssertAllClassified = true;

export type EmbedApiErrorCode = Listed;

export const KNOWN_CODES: ReadonlySet<string> = new Set<string>(EMBED_ERROR_CODES);
