import { z } from 'zod';

export const ApiErrorCode = z.enum([
  'validation_failed',
  'unauthenticated',
  'forbidden',
  'not_found',
  'slug_taken',
  'workspace_limit',
  'unsupported_media_type',
  'authorization_pending',
  'expired_token',
  'access_denied',
  'payload_too_large',
  'invalid_graph',
  'report_limit',
  'rate_limited',
  'unknown_field',
  'invalid_query',
  'version_conflict',
  'in_use',
  'publish_blocked',
  'datasource_inactive',
  'blocked_host',
  'datasource_not_read_only',
  'dataset_not_embeddable',
  'datasource_unreachable',
  'datasource_auth_failed',
  'query_failed',
  'query_timeout',
  'invalid_api_key',
  'invalid_token',
  'origin_not_allowed',
  'dashboard_not_published',
  'invalid_tenant_value',
  'atlas_plan_required',
  'plan_limit_exceeded',
  'billing_unconfigured',
  'invalid_signature',
  'duplicate_utr',
  'ai_unconfigured',
  'ai_generation_failed',
  'email_unconfigured',
  'internal',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ApiErrorCode,
    message: z.string(),
    requestId: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

type EmbedErrorCode =
  | 'unknown_field'
  | 'invalid_query'
  | 'version_conflict'
  | 'in_use'
  | 'publish_blocked'
  | 'datasource_inactive'
  | 'blocked_host'
  | 'datasource_not_read_only'
  | 'dataset_not_embeddable'
  | 'datasource_unreachable'
  | 'datasource_auth_failed'
  | 'query_failed'
  | 'query_timeout'
  | 'invalid_api_key'
  | 'invalid_token'
  | 'origin_not_allowed'
  | 'dashboard_not_published'
  | 'invalid_tenant_value';

/** HTTP status and fixed message per Embed error code. Raw driver messages are never used. */
export const EMBED_ERRORS: Record<EmbedErrorCode, { status: number; message: string }> = {
  unknown_field: { status: 400, message: 'The query references a field that does not exist' },
  invalid_query: { status: 400, message: 'The query is not valid for this dataset' },
  version_conflict: { status: 409, message: 'This item was changed by someone else' },
  in_use: { status: 409, message: 'This item is in use and cannot be changed or removed' },
  publish_blocked: { status: 409, message: 'The dashboard cannot be published yet' },
  datasource_inactive: { status: 409, message: 'The datasource has not passed its connection test' },
  blocked_host: { status: 422, message: 'This host is not allowed' },
  datasource_not_read_only: { status: 422, message: 'The database user must be read-only' },
  dataset_not_embeddable: { status: 422, message: 'The dataset is not enabled for embedding' },
  datasource_unreachable: { status: 502, message: 'Could not connect to the datasource' },
  datasource_auth_failed: { status: 502, message: 'The datasource rejected the credentials' },
  query_failed: { status: 502, message: 'The query could not be completed' },
  query_timeout: { status: 504, message: 'The query took too long' },
  invalid_api_key: { status: 401, message: 'The API key is not valid' },
  invalid_token: { status: 401, message: 'The embed token is not valid' },
  origin_not_allowed: { status: 403, message: 'This origin is not allowed to embed' },
  dashboard_not_published: { status: 409, message: 'The dashboard is not published' },
  invalid_tenant_value: { status: 422, message: 'The tenant value is not valid for this dashboard' },
};

/** Atlas-specific error codes (docs/specs/atlas.md §5). */
export const ATLAS_ERRORS = {
  atlas_plan_required: { status: 403, message: 'Atlas is not enabled for this workspace' },
} as const satisfies Partial<Record<ApiErrorCode, { status: number; message: string }>>;

/** Builds an error body. Messages must never contain SQL, emails, tokens or stack traces. */
export function apiErrorBody(
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: { path: string; message: string }[],
): ApiError {
  return {
    error: {
      code,
      message,
      requestId,
      ...(details ? { details } : {}),
    },
  };
}
