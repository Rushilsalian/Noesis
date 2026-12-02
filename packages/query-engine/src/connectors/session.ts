import type { Connector, Dialect } from '../types';
import type { Closable } from './pool-cache';

export type Row = Record<string, unknown>;

/** Result of the DDL probe used by the read-only verification. */
export type DdlProbeOutcome =
  | { kind: 'allowed' }
  | { kind: 'denied'; code: string }
  | { kind: 'error'; code: string | null };

/**
 * One-off (non-pooled) connection used by the connection test. Fixed catalog queries only.
 */
export interface TestSession {
  readonly dialect: Dialect;
  serverVersion(): Promise<string | null>;
  query(sql: string, params?: readonly unknown[]): Promise<Row[]>;
  /** `BEGIN; CREATE TABLE <name>(x int); ROLLBACK` where the dialect supports it. */
  ddlProbe(tableName: string): Promise<DdlProbeOutcome>;
  close(): Promise<void>;
}

export type PooledConnector = Connector & Closable;

export const PROBE_TABLE_RE = /^noesis_ro_probe_[0-9a-f]{8}$/;

export function assertProbeName(name: string): void {
  if (!PROBE_TABLE_RE.test(name)) throw new Error('invalid probe table name');
}

/** Never exceed this many bytes of server version text. */
export function cleanVersion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const first = raw.split(/\r?\n/)[0]?.trim() ?? '';
  return first ? first.slice(0, 200) : null;
}
