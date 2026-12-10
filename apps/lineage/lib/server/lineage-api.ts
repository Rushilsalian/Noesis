import { createLineageApi } from '@noesis/lineage-server';

/** Lineage app mount of the share and CLI API. Device-flow links point at this app's own origin. */
export const lineageApi = createLineageApi({
  publicBaseUrl: () => process.env.NEXT_PUBLIC_LINEAGE_APP_URL,
});
