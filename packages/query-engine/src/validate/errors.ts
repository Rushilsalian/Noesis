import type { ApiErrorCode } from '@noesis/shared';

export interface ErrorDetail {
  path: string;
  message: string;
}

const ENGINE_CODES = [
  'unknown_field',
  'invalid_query',
  'dataset_not_embeddable',
  'datasource_inactive',
  'blocked_host',
  'datasource_not_read_only',
  'datasource_unreachable',
  'datasource_auth_failed',
  'query_failed',
  'query_timeout',
  'not_found',
  'forbidden',
  'internal',
] as const satisfies readonly ApiErrorCode[];

export type EngineErrorCode = (typeof ENGINE_CODES)[number];

export function isEngineErrorCode(value: unknown): value is EngineErrorCode {
  return typeof value === 'string' && (ENGINE_CODES as readonly string[]).includes(value);
}

/**
 * The only error type the engine throws on purpose. The message is always the code:
 * driver messages can echo values and are never carried.
 */
export class QueryEngineError extends Error {
  readonly code: EngineErrorCode;
  readonly details: ErrorDetail[];

  constructor(code: EngineErrorCode, details: ErrorDetail[] = []) {
    super(code);
    this.name = 'QueryEngineError';
    this.code = code;
    this.details = details;
  }
}

/**
 * Maps anything thrown (driver, connector, network) to a QueryEngineError without reading
 * its message. Connectors may throw errors that carry a known `code` property.
 */
export function toEngineError(e: unknown, fallback: EngineErrorCode): QueryEngineError {
  if (e instanceof QueryEngineError) return e;
  if (typeof e === 'object' && e !== null && 'code' in e) {
    const code = (e as { code: unknown }).code;
    if (isEngineErrorCode(code)) return new QueryEngineError(code);
  }
  return new QueryEngineError(fallback);
}
