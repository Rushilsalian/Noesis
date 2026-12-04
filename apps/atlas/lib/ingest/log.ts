import 'server-only';

type LogValue = string | number | boolean | null;

const ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'event',
  'runId',
  'source',
  'trigger',
  'status',
  'errorCode',
  'rowsSeen',
  'rowsInserted',
  'rowsUpdated',
  'rowsUnchanged',
  'rowsRejected',
  'rowsUnmatched',
  'requests',
  'durationMs',
  'batches',
]);

/**
 * Structured ingestion log. Only allow-listed keys are emitted (counts, ids, codes), so project
 * names, promoter names, URLs and response bodies cannot reach the logs by accident.
 */
export function logIngest(fields: Record<string, LogValue>): void {
  const out: Record<string, LogValue> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (ALLOWED_KEYS.has(k)) out[k] = v;
  }
  console.log(JSON.stringify({ scope: 'atlas.ingest', ...out }));
}
