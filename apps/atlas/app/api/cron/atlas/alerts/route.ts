import { NextResponse } from 'next/server';
import { createServiceSupabase } from '@noesis/db/service';
import { evaluateAtlasWatches } from '../../../../../lib/server/alerts-evaluator';
import { isCronAuthorised } from '../../../../../lib/ingest/cron-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE = { 'cache-control': 'no-store' } as const;

/** Scheduled evaluation of watched micro-market alert rules across Mumbai MMR and Bengaluru. */
export async function GET(request: Request): Promise<Response> {
  if (!isCronAuthorised(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE });
  }

  try {
    const db = createServiceSupabase();
    const summary = await evaluateAtlasWatches(db);
    return NextResponse.json({ ok: true, ...summary }, { status: 200, headers: NO_STORE });
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'evaluation_failed' }, { status: 500, headers: NO_STORE });
  }
}

