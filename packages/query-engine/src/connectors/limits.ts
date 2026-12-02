/** Hard budget for the bytes a single query may return before the connector stops reading. */
export const MAX_RESULT_BYTES = 16 * 1024 * 1024;

/** Rows fetched per round trip when reading through a server-side cursor. */
export const FETCH_BATCH_ROWS = 200;

/** Cheap size estimate of one row (strings dominate; everything else is counted as 16 bytes). */
export function approxRowBytes(row: readonly unknown[]): number {
  let n = 0;
  for (const v of row) {
    if (typeof v === 'string') n += v.length;
    else if (v instanceof Uint8Array) n += v.byteLength;
    else n += 16;
  }
  return n;
}

/**
 * Accumulates rows under both caps. `push` returns true while more rows may be read; once it
 * returns false the caller must stop reading and cancel/destroy the source.
 */
export class RowBudget {
  readonly rows: unknown[][] = [];
  truncated = false;
  private bytes = 0;

  constructor(
    private readonly maxRows: number,
    private readonly maxBytes: number = MAX_RESULT_BYTES,
  ) {}

  push(row: unknown[]): boolean {
    if (this.rows.length >= this.maxRows) {
      // The (maxRows + 1)th row proves there is more data.
      this.truncated = true;
      return false;
    }
    this.bytes += approxRowBytes(row);
    this.rows.push(row);
    if (this.bytes > this.maxBytes) {
      this.truncated = true;
      return false;
    }
    return true;
  }
}
