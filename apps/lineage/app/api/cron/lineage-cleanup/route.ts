import { createLineageCleanupHandlers } from '@noesis/lineage-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const GET = createLineageCleanupHandlers().GET;
