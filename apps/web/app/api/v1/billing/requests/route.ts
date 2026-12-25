import { billingApi } from '../../../../../lib/server/billing/handlers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const POST = billingApi.createRequest;
