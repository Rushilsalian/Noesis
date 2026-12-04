
/**
 * Fixed, content-free error codes. Codes are the only failure detail that reaches logs, the
 * database (`noesis_atlas_ingest_runs.error_code`, `^[a-z0-9_]{1,40}$`) or HTTP bodies.
 */
export const INGEST_ERROR_CODES = [
  'source_access_not_confirmed',
  'source_endpoint_unverified',
  'source_not_found',
  'source_not_approved',
  'source_paused',
  'source_rejected',
  'unknown_source',
  'insecure_url',
  'host_not_allowed',
  'redirect_off_host',
  'too_many_redirects',
  'response_too_large',
  'request_timeout',
  'request_failed',
  'request_budget_exhausted',
  'robots_disallowed',
  'robots_unreadable',
  'http_blocked',
  'http_error',
  'upstream_unavailable',
  'rpc_failed',
  'rpc_bad_response',
  'bad_cursor',
  'bad_input',
  'internal_error',
] as const;

export type IngestErrorCode = (typeof INGEST_ERROR_CODES)[number];

/**
 * Codes that mean "the source (or its owner) said no": the run is `blocked`, not `error`, and the
 * database pauses the source. Our own gates (`source_access_not_confirmed`,
 * `source_endpoint_unverified`) are deliberately NOT here: they are our refusal, not the
 * source's, and must never pause the source.
 */
const BLOCKING: ReadonlySet<IngestErrorCode> = new Set<IngestErrorCode>([
  'robots_disallowed',
  'robots_unreadable',
  'http_blocked',
]);

export class IngestError extends Error {
  readonly code: IngestErrorCode;

  constructor(code: IngestErrorCode) {
    // The message is the code: never interpolate URLs, bodies or row values.
    super(code);
    this.name = 'IngestError';
    this.code = code;
  }

  /** True when the run must be finished as `blocked` (and the source paused). */
  get blocking(): boolean {
    return BLOCKING.has(this.code);
  }
}

export function toIngestError(err: unknown): IngestError {
  return err instanceof IngestError ? err : new IngestError('internal_error');
}
