import type { AtlasCity } from '@noesis/shared';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isCronAuthorised } from '../../../../../lib/ingest/cron-auth';
import { createIngestDb } from '../../../../../lib/ingest/db';
import { IngestError, toIngestError } from '../../../../../lib/ingest/errors';
import { assertSourceApproved } from '../../../../../lib/ingest/guard';
import { logIngest } from '../../../../../lib/ingest/log';
import { buildOverpassIncrementalQuery } from '../../../../../lib/ingest/osm-features';
import { runOsmFeatureBatches } from '../../../../../lib/ingest/osm-runner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const TIMEOUT_MS = 12_000;
const NO_STORE = { 'cache-control': 'no-store' } as const;

const OverpassReply = z.object({ elements: z.array(z.unknown()) });

function json(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

async function* fetchIncrementalOverpass(sinceIso: string, city: AtlasCity): AsyncIterable<readonly unknown[]> {
  const ql = buildOverpassIncrementalQuery(sinceIso, city);
  let res: Response;
  try {
    res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'user-agent': 'NoesisAtlasBuild/0.1',
      },
      body: new URLSearchParams({ data: ql }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new IngestError('upstream_unavailable');
    }
    throw new IngestError('upstream_unavailable');
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new IngestError('upstream_unavailable');
  }
  const parsed = OverpassReply.safeParse(await res.json());
  if (!parsed.success) throw new IngestError('upstream_unavailable');
  if (parsed.data.elements.length > 0) yield parsed.data.elements;
}

/** Daily OpenStreetMap MMR incremental sync (spec §4). Counts and codes only in body and logs. */
export async function GET(request: Request): Promise<Response> {
  if (!isCronAuthorised(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    const db = createIngestDb();
    const source = await assertSourceApproved(db, 'osm');
    const fallbackSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const sinceIso = source.lastIngestedAt ?? fallbackSince;

    const results = [];
    for (const city of ['MMR', 'BLR'] as const) {
      results.push(
        await runOsmFeatureBatches({
          db,
          source,
          trigger: 'cron',
          city,
          batches: fetchIncrementalOverpass(sinceIso, city),
        }),
      );
    }
    const last = results[results.length - 1]!;
    const totalCounts = results.reduce(
      (acc, r) => ({
        rowsSeen: acc.rowsSeen + r.counts.rowsSeen,
        rowsInserted: acc.rowsInserted + r.counts.rowsInserted,
        rowsUpdated: acc.rowsUpdated + r.counts.rowsUpdated,
        rowsUnchanged: acc.rowsUnchanged + r.counts.rowsUnchanged,
        rowsRejected: acc.rowsRejected + r.counts.rowsRejected,
        rowsUnmatched: acc.rowsUnmatched + r.counts.rowsUnmatched,
      }),
      { rowsSeen: 0, rowsInserted: 0, rowsUpdated: 0, rowsUnchanged: 0, rowsRejected: 0, rowsUnmatched: 0 },
    );

    return json(
      {
        ok: results.every((r) => r.status === 'ok' || r.status === 'partial'),
        runId: last.runId,
        status: last.status,
        errorCode: last.errorCode,
        counts: totalCounts,
      },
      200,
    );
  } catch (err) {
    const e = toIngestError(err);
    logIngest({ event: 'cron_failed', source: 'osm', trigger: 'cron', errorCode: e.code });
    const refusal =
      e.code === 'source_not_approved' ||
      e.code === 'source_paused' ||
      e.code === 'source_not_found' ||
      e.code === 'source_rejected';
    return json({ ok: false, status: refusal ? 'refused' : 'error', errorCode: e.code }, refusal ? 200 : 500);
  }
}

