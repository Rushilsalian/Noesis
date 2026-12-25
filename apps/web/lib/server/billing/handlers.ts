import { createBillingHandlers } from '@noesis/billing/handlers';

/** Console mount of the payment-request routes. Admin approve/reject links point back at this app. */
export const billingApi = createBillingHandlers({
  adminOrigin: (request) =>
    process.env.NEXT_PUBLIC_WEB_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    new URL(request.url).origin,
});
