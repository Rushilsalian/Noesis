import { scansApi } from '../../../../../../lib/server/scans-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = scansApi.item.GET;
export const PATCH = scansApi.item.PATCH;
export const DELETE = scansApi.item.DELETE;
