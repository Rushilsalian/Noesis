# Embed by Noesis example: Next.js host app

A sample SaaS app that embeds a published Noesis dashboard for two **synthetic** tenants, `acme` and `globex`
(the demo data also contains `initech`, which this example does not use). Each tenant sees different data from the
same dashboard.

**This is a demo.** The sign-in is fake (you pick a tenant) and all data is synthetic. Do not put real credentials
or customer data in it.

## How it works

1. You "sign in" as a tenant. The choice is stored in an httpOnly, HMAC-signed cookie.
2. `POST /api/noesis-token` (Node runtime) reads the tenant from that cookie only (never from the request body or
   query), calls `${NOESIS_BASE_URL}/api/v1/embed-tokens` with `NOESIS_API_KEY`, and returns only
   `{ token, expiresAt }`. The API key never reaches the browser.
3. `/dashboard` renders `NoesisDashboard` from `noesis-embed/react`; its `getToken` calls the route above, so the SDK
   refreshes tokens on its own. `/web-component` shows the same thing with the `<noesis-dashboard>` element.
4. Switching tenant signs in as the other one; the embed is remounted and re-mints.

## Environment variables

Names only; see `.env.example`.

| Name | Where | Purpose |
|---|---|---|
| `NOESIS_BASE_URL` | server | Noesis deployment serving `/api/v1` (also handed to the SDK as `baseUrl`) |
| `NOESIS_API_KEY` | server only | API key of the Noesis Demo workspace. Never `NEXT_PUBLIC_` |
| `NOESIS_DASHBOARD_ID` | server | UUID of the published demo dashboard |
| `DEMO_SESSION_SECRET` | server only | At least 32 random characters; signs the sign-in cookie |

Missing or invalid values make the token route fail closed (500, nothing is sent upstream).

## Setup (once, in the Noesis console)

1. Create a workspace named **Noesis Demo**.
2. Add the demo datasource and datasets over `noesis_demo_orders` / `noesis_demo_customers`, with `tenant_column`
   `tenant_id`, and mark them embeddable.
3. Build a dashboard and **publish** it. Copy its id into `NOESIS_DASHBOARD_ID`.
4. Settings, Embed: create an **API key** and copy it once into `NOESIS_API_KEY`.
5. Settings, Embed, allowed origins: add this app's origin (`http://localhost:3002` locally and the deployed
   `https://<project>.vercel.app` origin).

## Run locally

```bash
pnpm install
pnpm -F noesis-embed build          # the example uses the built SDK
cp examples/nextjs-host/.env.example examples/nextjs-host/.env.local   # then fill it in
pnpm -F nextjs-host-example dev      # http://localhost:3002
```

Tests: `pnpm -F nextjs-host-example test`.

## Deploy on Vercel

Create a **separate** Vercel project named `noesis-nextjs-host` from this repository with:

- Root Directory: `examples/nextjs-host`
- Include source files outside of the Root Directory: enabled (the workspace package `noesis-embed` is built from
  `packages/embed-sdk`)
- Install command `pnpm install`; build command `pnpm -F noesis-embed build && pnpm build`
- The four environment variables above (Production)

No Docker is involved. Then add the deployed origin to the Noesis Demo workspace's allowed origins.

## Look and feel

The app is a fictional SaaS product ("Tallyfold") in plain CSS. It does not use `@noesis/ui` and has no Tailwind
dependency: it shows what a customer writes. `app/brand.css` holds the brand tokens and the `--noesis-*` overrides
that theme the embedded dashboard from the host page (they beat the SDK defaults; see `/docs/embed/theming`). It is
the only file here with colour literals and is allow-listed by `scripts/check-no-hex.mjs`.
