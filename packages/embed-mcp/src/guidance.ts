import { EMBED_ERRORS } from '@noesis/shared';
import { ToolError } from './mint';

type EmbedErrorCode = keyof typeof EMBED_ERRORS;

/** What to do about each embed error. Status and message come from the shared catalog. */
const FIXES: Record<EmbedErrorCode, string[]> = {
  invalid_api_key: [
    'Check NOESIS_API_KEY is set on the server that mints tokens and starts with nk_.',
    'The key may be revoked: create a new one in Settings → API keys and rotate it.',
  ],
  invalid_token: [
    'The token expired or was minted for another dashboard: pass getToken so the SDK refreshes it.',
    'Make sure dashboardId in the component matches the one the token was minted for.',
  ],
  origin_not_allowed: [
    'Add the exact page origin (scheme + host + port, e.g. https://app.example.com) to Settings → Embed settings → Allowed origins.',
    'localhost needs its own entry, including the port.',
  ],
  dashboard_not_published: ['Publish the dashboard in the console. Embeds only serve the published version.'],
  invalid_tenant_value: [
    'tenantValue must be a non-empty trimmed string (≤128 chars) or a safe integer.',
    "Its type must match the dataset's tenant column (number vs text).",
  ],
  dataset_not_embeddable: ['Set a tenant column on the dataset and enable embedding for it.'],
  publish_blocked: ['Every chart must use an embeddable dataset with a tenant column before publishing.'],
  datasource_inactive: ['Run the connection test on the datasource until it passes.'],
  datasource_not_read_only: ['Connect with a database user that has read-only grants, or have a workspace admin accept write access on the datasource.'],
  datasource_unreachable: ['Allow Noesis to reach the database host (firewall/IP allow-list) and check host and port.'],
  datasource_auth_failed: ['Update the datasource credentials in the console.'],
  blocked_host: ['Private, loopback and link-local hosts are refused. Use a publicly reachable host.'],
  query_failed: ['Check the dataset query in the console preview; the underlying table or column may have changed.'],
  query_timeout: ['Narrow the chart (filters, smaller ranges) or add indexes; queries have a statement timeout.'],
  unknown_field: ['The chart references a field that no longer exists in the dataset. Edit the chart.'],
  invalid_query: ['Edit the chart: its aggregation or filter is not valid for the dataset.'],
  version_conflict: ['Reload: someone else changed this item.'],
  in_use: ['Remove the charts or dashboards that use this item first.'],
};

export function explainError(code: string): { code: string; status: number; message: string; fixes: string[] } {
  if (!Object.hasOwn(EMBED_ERRORS, code)) {
    throw new ToolError(`Unknown embed error code. Known: ${Object.keys(EMBED_ERRORS).join(', ')}`);
  }
  const c = code as EmbedErrorCode;
  return { code: c, ...EMBED_ERRORS[c], fixes: FIXES[c] };
}

export const GO_LIVE_CHECKLIST: readonly string[] = [
  "Every dataset used by the dashboard has a tenant column, and the tenant value type matches it.",
  'The datasource user is read-only and the connection test passes.',
  'The dashboard is published.',
  'Each production origin is in Allowed origins; remove localhost entries you no longer need.',
  'Tokens are minted on your server, from the signed-in session, with NOESIS_API_KEY in server env only.',
  'The browser never sends the tenant; your token route ignores the request body for it.',
  'The component gets getToken so tokens refresh before they expire (max 15 minutes).',
  'Fixed filters (per-user restrictions) are set in the token, not on the client.',
  'Your token route logs status codes only, never tokens or tenant values.',
  'An API key rotation plan exists (create new key → deploy → revoke old key).',
];
