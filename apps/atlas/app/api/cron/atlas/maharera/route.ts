import { NextResponse } from 'next/server';
import { isCronAuthorised } from '../../../../../lib/ingest/cron-auth';
import { createIngestDb } from '../../../../../lib/ingest/db';
import { startCursorFor } from '../../../../../lib/ingest/cursor';
import { toIngestError } from '../../../../../lib/ingest/errors';
import { assertSourceApproved } from '../../../../../lib/ingest/guard';
import { createPoliteFetcher, MAHARERA_HOSTS } from '../../../../../lib/ingest/http';
import { logIngest } from '../../../../../lib/ingest/log';
import { assertAccessConfirmed } from '../../../../../lib/ingest/maharera';
import { runMaharera } from '../../../../../lib/ingest/runner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BUDGET_MS = 45_000;
const MAX_REQUESTS = 20;
const NO_STORE = { 'cache-control': 'no-store' } as const;

function json(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** Daily MahaRERA increment (spec §4). Counts and codes only in the body and in logs. */
export async function GET(request: Request): Promise<NextResponse> {
  if (!isCronAuthorised(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    const db = createIngestDb();
    const source = await assertSourceApproved(db, 'maharera');
    // Check the access gate before beginning a run: a disabled fetcher must not record a
    // 'blocked' run, because that pauses the source and only a human can clear a pause.
    assertAccessConfirmed(source);
    const fetcher = createPoliteFetcher({
      allowedHosts: MAHARERA_HOSTS,
      maxRequests: MAX_REQUESTS,
      deadline: Date.now() + BUDGET_MS,
    });
    const today = new Date().toISOString().slice(0, 10);
    const result = await runMaharera({
      db,
      source,
      trigger: 'cron',
      // Resume an unfinished run, else go incremental from the last cursor's watermark.
      startCursor: await startCursorFor(db, source.id, source.lastIngestedAt?.slice(0, 10) ?? today, {
        resumeAnyWindow: true,
      }),
      fetchContext: { source, fetcher },
      budgetMs: BUDGET_MS,
    });
    return json(
      {
        ok: result.status === 'ok' || result.status === 'partial',
        runId: result.runId,
        status: result.status,
        errorCode: result.errorCode,
        counts: result.counts,
        requests: fetcher.requests,
      },
      200,
    );
  } catch (err) {
    const e = toIngestError(err);
    logIngest({ event: 'cron_failed', source: 'maharera', trigger: 'cron', errorCode: e.code });
    // Guard refusals (not approved / paused / unknown) are expected states, not server faults.
    const refusal =
      e.code === 'source_access_not_confirmed' || e.code === 'source_not_approved' || e.code === 'source_paused' || e.code === 'source_not_found' || e.code === 'source_rejected';
    return json({ ok: false, status: refusal ? 'refused' : 'error', errorCode: e.code }, refusal ? 200 : 500);
  }
}

