import { createLineageApi, legacyMount } from '@noesis/lineage-server';

/**
 * Deprecated mount of the Lineage share and CLI API (CLI 0.1.x hard-codes this host and httpx does not
 * follow redirects on POST). Behaves as before until the sunset date, then returns 410 (spec D8).
 * Device-flow links point at this app's own origin: old CLIs require that prefix.
 */
export const lineageApi = createLineageApi({
  publicBaseUrl: () => process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_WEB_APP_URL,
  wrap: (handler) => legacyMount(handler),
});
