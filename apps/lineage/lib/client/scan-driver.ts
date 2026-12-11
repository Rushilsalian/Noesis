import { ApiError, PlanLimitInfo, ScanStepResponse, ScanSummary, SCAN_CONSENT_VERSION, type CreateScanRequest } from '@noesis/shared';

/** What the browser shows while it drives the three server steps: create, read the catalog, parse. */
export type ScanStep = 'creating' | 'reading' | 'parsing' | 'done';

export interface ScanFailure {
  code: string;
  message: string;
  /** Set for `plan_limit_exceeded`: drives the upgrade call to action. */
  planLimit?: PlanLimitInfo;
  /** The step to resume when the failure was only a lost connection; null when a new scan is needed. */
  resumeFrom: 'catalog' | 'parse' | null;
  scanId?: string;
}

export type ScanOutcome = { ok: true; scan: ScanSummary } | { ok: false; failure: ScanFailure };

export interface DriveInput {
  workspaceId: string;
  datasourceId: string;
  label: string;
  schemas?: string[] | undefined;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const NETWORK: ScanFailure = {
  code: 'network',
  message: 'Lost the connection. Check your network and retry.',
  resumeFrom: null,
};

async function post(
  fetchImpl: FetchLike,
  url: string,
  body?: unknown,
): Promise<{ status: number; json: unknown } | null> {
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      cache: 'no-store',
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const text = await res.text().catch(() => '');
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } catch {
    return null;
  }
}

function failureFrom(json: unknown, scanId?: string): ScanFailure {
  const err = ApiError.safeParse(json);
  const body = (json ?? {}) as { limit?: unknown; used?: unknown; plan?: unknown; resetAt?: unknown };
  // The 403 body is the error envelope plus the limit fields at the top level.
  const limit = PlanLimitInfo.safeParse({
    limit: body.limit,
    used: body.used,
    plan: body.plan,
    ...(body.resetAt !== undefined ? { resetAt: body.resetAt } : {}),
  });
  const code = err.success ? err.data.error.code : 'internal';
  return {
    code,
    message: err.success ? err.data.error.message : 'Something went wrong. Try again.',
    resumeFrom: null,
    ...(code === 'plan_limit_exceeded' && limit.success ? { planLimit: limit.data } : {}),
    ...(scanId ? { scanId } : {}),
  };
}

/**
 * Runs (or resumes) a hosted scan. The server owns every decision (limits, consent, caps); this only sequences the
 * calls and reports progress. `from` resumes a scan whose connection dropped: both server steps are idempotent.
 */
export async function driveScan(
  input: DriveInput,
  onStep: (step: ScanStep, scan?: ScanSummary) => void,
  opts: { fetchImpl?: FetchLike; resume?: { scanId: string; from: 'catalog' | 'parse' } } = {},
): Promise<ScanOutcome> {
  const fetchImpl: FetchLike = opts.fetchImpl ?? ((i, init) => fetch(i, init));
  let scan: ScanSummary | null = null;
  let next: 'catalog' | 'parse' | null = opts.resume?.from ?? 'catalog';
  let scanId = opts.resume?.scanId;

  if (!opts.resume) {
    onStep('creating');
    const body: CreateScanRequest = {
      workspaceId: input.workspaceId,
      datasourceId: input.datasourceId,
      label: input.label,
      ...(input.schemas && input.schemas.length > 0 ? { schemas: input.schemas } : {}),
      consent: { hostedNotice: true, version: SCAN_CONSENT_VERSION },
    };
    const created = await post(fetchImpl, '/api/v1/lineage/scans', body);
    if (!created) return { ok: false, failure: NETWORK };
    const parsed = ScanSummary.safeParse(created.json);
    if (created.status !== 201 || !parsed.success) return { ok: false, failure: failureFrom(created.json) };
    scan = parsed.data;
    scanId = scan.id;
  }
  if (!scanId) return { ok: false, failure: failureFrom(null) };

  while (next) {
    onStep(next === 'catalog' ? 'reading' : 'parsing', scan ?? undefined);
    const stepBody = next === 'catalog' && input.schemas && input.schemas.length > 0 ? { schemas: input.schemas } : undefined;
    const res = await post(fetchImpl, `/api/v1/lineage/scans/${encodeURIComponent(scanId)}/${next}`, stepBody);
    if (!res) return { ok: false, failure: { ...NETWORK, resumeFrom: next, scanId } };
    const parsed = ScanStepResponse.safeParse(res.json);
    if (res.status !== 200 || !parsed.success) return { ok: false, failure: failureFrom(res.json, scanId) };
    scan = parsed.data.scan;
    next = parsed.data.next;
  }

  if (!scan || scan.status !== 'ready') {
    return {
      ok: false,
      failure: {
        code: scan?.errorCode ?? 'internal',
        message: 'The scan did not finish. Start a new scan.',
        resumeFrom: null,
        ...(scanId ? { scanId } : {}),
      },
    };
  }
  onStep('done', scan);
  return { ok: true, scan };
}

/** Friendly text for the stored error codes shown in the scans list. */
export function scanErrorText(code: string | null): string {
  switch (code) {
    case 'stale_timeout':
      return 'The scan stopped before it finished (the page was closed or the connection dropped).';
    case 'catalog_too_large':
      return 'This database is too large for a hosted scan. Use the free CLI instead.';
    case 'datasource_deleted':
      return 'The connection was deleted during the scan.';
    case 'datasource_inactive':
      return 'The connection has not passed its test.';
    case 'datasource_unreachable':
      return 'Could not reach the database.';
    case 'datasource_auth_failed':
      return 'The database rejected the credentials.';
    case 'query_timeout':
      return 'Reading the database took too long.';
    case 'parse_failed':
      return 'The scan could not be parsed. It does not count toward your monthly limit.';
    case 'parse_timeout':
      return 'Parsing took too long. It does not count toward your monthly limit.';
    case 'invalid_graph':
      return 'The file is not a valid lineage graph.';
    default:
      return 'The scan failed.';
  }
}
