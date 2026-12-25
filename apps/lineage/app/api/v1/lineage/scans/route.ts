import { scansApi } from '../../../../../lib/server/scans-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const POST = scansApi.collection.POST;
export const GET = scansApi.collection.GET;
