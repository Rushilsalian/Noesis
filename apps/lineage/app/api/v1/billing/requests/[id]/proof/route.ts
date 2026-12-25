import { billingApi } from '../../../../../../../lib/server/billing-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

export const POST = billingApi.submitProof;
