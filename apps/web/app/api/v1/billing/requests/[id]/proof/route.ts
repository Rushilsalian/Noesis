import { billingApi } from '../../../../../../../lib/server/billing/handlers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

export const POST = billingApi.submitProof;
