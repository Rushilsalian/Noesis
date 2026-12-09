# Embed errors and go-live checklist

API errors look like `{"error":{"code","message","requestId"}}`. Status codes and messages come from `EMBED_ERRORS` in `packages/shared/src/errors.ts`. The same fixes are served by the MCP tool `embed_explain_error`.

| Code | HTTP | Fix |
|---|---|---|
| `invalid_api_key` | 401 | `NOESIS_API_KEY` missing on the minting server, not `nk_…`, or revoked. Create a new key in Settings → API keys and rotate it. |
| `invalid_token` | 401 | Token expired or minted for another dashboard. Pass `getToken` so the SDK refreshes; check `dashboardId` matches. |
| `origin_not_allowed` | 403 | Add the exact page origin (scheme + host + port) under Settings → Embed settings → Allowed origins. localhost needs its own entry with port. |
| `dashboard_not_published` | 409 | Publish the dashboard; embeds serve only the published version. |
| `invalid_tenant_value` | 422 | Non-empty trimmed string ≤128 chars or a safe integer, of the same type as the dataset's tenant column. |
| `dataset_not_embeddable` | 422 | Set a tenant column on the dataset and enable embedding. |
| `publish_blocked` | 409 | Every chart must use an embeddable dataset with a tenant column. |
| `datasource_inactive` | 409 | Run the datasource connection test until it passes. |
| `datasource_not_read_only` | 422 | Connect with a read-only database user. |
| `datasource_unreachable` | 502 | Allow Noesis through the firewall / IP allow-list; check host and port. |
| `datasource_auth_failed` | 502 | Update the datasource credentials. |
| `blocked_host` | 422 | Private, loopback and link-local hosts are refused; use a publicly reachable host. |
| `query_failed` | 502 | Check the dataset in the console preview; a table or column may have changed. |
| `query_timeout` | 504 | Narrow the chart (filters, ranges) or add indexes. |
| `unknown_field` | 400 | Chart references a field no longer in the dataset; edit the chart. |
| `invalid_query` | 400 | Chart aggregation or filter is invalid for the dataset; edit the chart. |
| `version_conflict` | 409 | Someone else changed the item; reload. |
| `in_use` | 409 | Remove dependent charts or dashboards first. |
| `rate_limited` | 429 | Back off and retry after the `Retry-After` header. |

## Go-live checklist

- [ ] Every dataset on the dashboard has a tenant column; the tenant value type matches it.
- [ ] Datasource user is read-only; connection test passes.
- [ ] Dashboard is published.
- [ ] Each production origin is allowed; stale localhost entries removed.
- [ ] Tokens are minted server-side from the signed-in session; `NOESIS_API_KEY` is in server env only.
- [ ] The token route never reads the tenant from the request.
- [ ] The component passes `getToken` (tokens last at most 15 minutes).
- [ ] Per-user restrictions are `fixedFilters` in the token.
- [ ] The token route logs status codes only, never tokens or tenant values.
- [ ] API key rotation plan: create new key → deploy → revoke old key.
