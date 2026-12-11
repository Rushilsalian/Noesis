import { createBillingHandlers } from '@noesis/billing/handlers';

/**
 * Lineage mount of the payment-request routes (same logic as the console). Approve and reject links in the
 * admin email always point at the console, where `/admin/payments` lives.
 */
export const billingApi = createBillingHandlers({
  adminOrigin: () =>
    process.env.NEXT_PUBLIC_WEB_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'https://app.usenoesis.dev',
});
