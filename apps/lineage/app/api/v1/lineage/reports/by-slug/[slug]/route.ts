import { lineageApi } from '../../../../../../../lib/server/lineage-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = lineageApi.reportBySlug.GET;
