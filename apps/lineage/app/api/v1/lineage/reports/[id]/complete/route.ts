import { lineageApi } from '../../../../../../../lib/server/lineage-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const POST = lineageApi.reportComplete.POST;
