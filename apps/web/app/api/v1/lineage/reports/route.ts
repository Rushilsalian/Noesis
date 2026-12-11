import { lineageApi } from '../../../../../lib/server/lineage-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const POST = lineageApi.reports.POST;
export const GET = lineageApi.reports.GET;
