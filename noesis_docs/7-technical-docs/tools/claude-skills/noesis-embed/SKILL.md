---
name: noesis-embed
description: Embed Noesis dashboards in a SaaS app with tenant isolation (Embed by Noesis, the noesis-embed SDK). Use when the user wants to add customer-facing or multi-tenant analytics dashboards to their product, wire up a server token route, use the NoesisDashboard React component or the noesis-dashboard web component, test what one tenant sees, or debug embed errors such as invalid_token, origin_not_allowed, invalid_tenant_value or dashboard_not_published.
---

# Embed by Noesis

A published Noesis dashboard is shown inside the user's app. **Their server** mints a short-lived token (≤ 15 min) with the workspace API key. The tenant is fixed inside that token. **Their frontend** renders the dashboard with the token, and Noesis injects the tenant filter on every query, server-side.

## Workflow

1. **Detect the stack.** Read `package.json`: Next.js App Router (`app/`), Next.js Pages, Express/Fastify/Hono, a React SPA, or plain HTML. Find how the app gets the signed-in user on the server (session helper, auth middleware) and where the user's tenant/org id lives.
2. **Server token route.** Add `POST /api/noesis-token` that:
   - authenticates the user from the **server session**;
   - takes the tenant from that session (**never** from the request body, query or headers);
   - calls `POST {NOESIS_BASE_URL}/api/v1/embed-tokens` with `Authorization: Bearer $NOESIS_API_KEY` and `{dashboardId, tenantValue, userId}`;
   - returns only `{token, expiresAt}` with `Cache-Control: no-store`, and logs status codes only.
   Templates for each stack are in `references/snippets.md`.
3. **Client.** `npm install noesis-embed`, then render `NoesisDashboard` (from `noesis-embed/react`) or the `<noesis-dashboard>` element. Always pass **`getToken`** so the SDK refreshes the token before it expires.
4. **Env.** `NOESIS_API_KEY` (server only, `nk_…`), `NOESIS_DASHBOARD_ID`, optional `NOESIS_BASE_URL` (default `https://app.usenoesis.dev`). Add them to `.env.local` / the host's secret store. Never commit them, and never give them a `NEXT_PUBLIC_` / `VITE_` prefix.
5. **Console steps the user must do.** Give the dataset a tenant column, publish the dashboard, and add each page origin under *Settings → Embed settings → Allowed origins*.
6. **Verify as one tenant.** If the user wants to see what tenant X sees, run `node scripts/mint-token.mjs <dashboardId> <tenantValue>` with `NOESIS_API_KEY` in the environment. It prints the token and its expiry. Then load the page, or explain an error with `references/errors.md`.
7. **Before go-live,** walk the checklist at the end of `references/errors.md`.

Paths to `scripts/` and `references/` are relative to this skill's folder.

## Hard rules

- The API key never reaches a browser, a client bundle, a URL, git, logs or chat. If the user pastes a key into chat, tell them to rotate it.
- The tenant value comes only from the server-side session. A route that reads the tenant from the request is a data leak between customers: refuse to write one.
- Mint tokens server-side per request; don't cache one token across users.
- Per-user restrictions go in the token as `fixedFilters`, not in client props.
- Never run `mint-token.mjs` against a URL the user did not set themselves; it sends the API key there.
- Don't log tokens or tenant values; log status codes and counts.
- Prefer the MCP server (`@noesis/embed-mcp`) if it is connected: `embed_snippet`, `embed_mint_token`, `embed_explain_error` and `embed_checklist` do the same jobs as tools.

## Reference

- SDK README: `packages/embed-sdk/README.md` in the Noesis repo, or https://app.usenoesis.dev/docs/embed
- Working host app: `examples/nextjs-host` (session cookie → token route → `NoesisDashboard` and the web component).
