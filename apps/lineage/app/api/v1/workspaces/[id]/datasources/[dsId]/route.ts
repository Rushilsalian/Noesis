import { datasourcesApi } from '../../../../../../../lib/server/scans-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = datasourcesApi.item.GET;
export const PATCH = datasourcesApi.item.PATCH;
export const DELETE = datasourcesApi.item.DELETE;
