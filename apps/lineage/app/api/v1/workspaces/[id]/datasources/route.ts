import { datasourcesApi } from '../../../../../../lib/server/scans-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = datasourcesApi.collection.GET;
export const POST = datasourcesApi.collection.POST;
