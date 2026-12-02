import type { Dialect } from '../types';

export type DatasourceErrorCode =
  | 'blocked_host'
  | 'datasource_unreachable'
  | 'datasource_auth_failed'
  | 'query_failed'
  | 'query_timeout'
  | 'internal';

/** Typed connector error. `message` is the code only; driver messages are never kept. */
export class DatasourceError extends Error {
  readonly code: DatasourceErrorCode;
  constructor(code: DatasourceErrorCode) {
    super(code);
    this.name = 'DatasourceError';
    this.code = code;
  }
}

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'EAI_AGAIN',
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

function field(err: unknown, key: string): unknown {
  return typeof err === 'object' && err !== null ? (err as Record<string, unknown>)[key] : undefined;
}

/** Classifies a driver error by its code/name only. The driver message is never returned. */
export function mapDriverError(dialect: Dialect, err: unknown): DatasourceError {
  if (err instanceof DatasourceError) return err;
  const code = field(err, 'code');
  const codeStr = typeof code === 'string' ? code : typeof code === 'number' ? String(code) : '';
  const errno = field(err, 'errno');
  const name = field(err, 'name');

  if (codeStr && NETWORK_CODES.has(codeStr)) return new DatasourceError('datasource_unreachable');

  if (dialect === 'postgres') {
    if (codeStr === '28P01' || codeStr === '28000') return new DatasourceError('datasource_auth_failed');
    if (codeStr === '57014') return new DatasourceError('query_timeout');
    if (codeStr.startsWith('08') || ['57P01', '57P02', '57P03', '53300'].includes(codeStr)) {
      return new DatasourceError('datasource_unreachable');
    }
    const message = field(err, 'message');
    if (!codeStr && typeof message === 'string' && /timeout|terminated unexpectedly|ECONN/i.test(message)) {
      return new DatasourceError('datasource_unreachable');
    }
  } else if (dialect === 'mysql') {
    if (['ER_ACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_ACCESS_DENIED_NO_PASSWORD_ERROR'].includes(codeStr)) {
      return new DatasourceError('datasource_auth_failed');
    }
    if (codeStr === 'ER_QUERY_TIMEOUT' || errno === 3024 || errno === 1028) return new DatasourceError('query_timeout');
    if (['PROTOCOL_CONNECTION_LOST', 'PROTOCOL_SEQUENCE_TIMEOUT', 'ER_BAD_DB_ERROR'].includes(codeStr)) {
      return new DatasourceError('datasource_unreachable');
    }
  } else {
    if (codeStr === 'ELOGIN') return new DatasourceError('datasource_auth_failed');
    if (codeStr === 'ECANCEL') return new DatasourceError('query_timeout');
    if (codeStr === 'ETIMEOUT') {
      return new DatasourceError(name === 'RequestError' ? 'query_timeout' : 'datasource_unreachable');
    }
    if (['ESOCKET', 'ECONNCLOSED', 'ENOTOPEN', 'EINSTLOOKUP', 'ECONNRESET'].includes(codeStr)) {
      return new DatasourceError('datasource_unreachable');
    }
  }
  return new DatasourceError('query_failed');
}

/**
 * Races `work` against a client-side deadline. On expiry `onTimeout` should destroy the
 * connection; the caller gets `query_timeout`.
 */
export async function withDeadline<T>(
  work: Promise<T>,
  ms: number,
  onTimeout: () => void,
  signal?: AbortSignal,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new DatasourceError('query_timeout'));
    }, ms);
    if (signal) {
      onAbort = () => {
        onTimeout();
        reject(new DatasourceError('query_timeout'));
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
  });
  try {
    return await Promise.race([work, guard]);
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    // Avoid an unhandled rejection from the losing branch.
    work.catch(() => undefined);
    guard.catch(() => undefined);
  }
}
