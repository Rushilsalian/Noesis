import { createWorkspaceRoute } from '@noesis/lineage-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const POST = createWorkspaceRoute;
