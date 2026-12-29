# Building noesis-embed: How We Built a Multi-Tenant Embedded Analytics SDK That Actually Works

*A case study on solving the hardest problem in embedded analytics: giving every customer their own data view without building it yourself.*

---

## The Problem: Embedded Analytics Is Broken

If you've ever tried to add analytics to a B2B SaaS product, you know the drill.

**Option 1: Build it yourself.** Six months later, you're maintaining a charting library, a query builder, a caching layer, role-based access control, and a data pipeline. Your engineers are writing SQL for customer-facing dashboards instead of building your core product.

**Option 2: Buy an embedded BI tool.** You pay enterprise prices for features you don't need, your customers get a generic "analytics" tab that looks nothing like your product, and you still have to figure out multi-tenancy yourself.

**Option 3: The "quick fix."** You iframe a Metabase/Looker/Superset instance, pass a filter in the URL, and pray no one figures out how to change the `tenant_id` parameter.

We've seen all three. None of them work well for early-to-mid-stage B2B SaaS companies.

---

## What We Actually Needed

When we started Noesis, we talked to 40+ SaaS founders. The pattern was consistent:

> *"I want to drop a dashboard into my product. Each customer sees only their data. It should look like my app, not a BI tool. I don't want to manage infrastructure. And I need it working this quarter."*

That's it. No "self-service analytics." No "ad-hoc exploration." No "embedded data apps." Just **dashboards that work for every tenant, securely, with our branding.**

So we built **Embed by Noesis** — and the `noesis-embed` npm package that powers it.

---

## The Architecture: Two Phases, One Goal

### Phase 2: The Console & Query Engine (Dec 2026)

We started with the hard part: **the backend that makes multi-tenant queries safe and fast.**

```
┌─────────────────────────────────────────────────────────────┐
│                    Noesis Console (Vercel)                  │
├─────────────────────────────────────────────────────────────┤
│  Datasources → Datasets → Dashboards → Publish              │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              Query Engine (packages/query-engine)           │
├─────────────────────────────────────────────────────────────┤
│  • Kysely compile-only (Postgres/MySQL/SQL Server)         │
│  • Field allow-lists (no string-built SQL, ever)           │
│  • Server-side tenant filter injection                     │
│  • Cache with per-tenant keys                              │
│  • Read-only connectors + SSRF guards                      │
│  • Statement timeouts, row caps, audit logs                │
└─────────────────────────────────────────────────────────────┘
```

**Key decisions:**

| Decision                                                     | Why It Matters                                                                                                                |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Kysely as compiler-only, not executor                        | We own timeouts, caps, and connection pooling. Drivers execute `{sql, parameters}` we give them.                            |
| Tenant filter injected server-side, first `WHERE` clause   | The query spec **never** contains a tenant field. Embed tokens are the only source.                                     |
| `noesis_demo_reader` role with `CONNECTION LIMIT 3`      | Demo data on shared Supabase — zero customer config to try it.                                                               |
| AES-256-GCM encrypted datasource secrets, AAD-bound to row   | Ciphertext can't be moved between rows. Rotation via key versioning.                                                          |
| SSRF guard: DNS resolve → pin IP → TLS with `servername` | Defeats DNS rebinding. Private hosts blocked on Vercel.                                                                       |
| Binary collation fix for string tenants                      | MySQL `ci`/MSSQL `CI_AS` make `'acme' = 'ACME '` true. We emit `col = ? AND CAST(col AS BINARY) = CAST(? AS BINARY)`. |

**The demo datasource** is the secret weapon: a pre-loaded Supabase project with 3 synthetic tenants (`acme`, `globex`, `initech`), 60K orders, 1.5K customers. You click "Add demo data" and you're building dashboards in 30 seconds. No credentials, no network setup.

### Phase 3: The SDK & Embed Surface (Dec 2026)

Once the console worked, we needed the **client-side piece** — the thing your customers actually see.

```
┌─────────────────────────────────────────────────────────────┐
│                    Your SaaS Backend                        │
│  POST /api/noesis-token (Node)                              │
│  → Reads tenant from signed httpOnly cookie                 │
│  → Calls Noesis /api/v1/embed-tokens with API key           │
│  → Returns { token, expiresAt } to browser                  │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    noesis-embed (React / Web Component)     │
├─────────────────────────────────────────────────────────────┤
│  • Shadow DOM — your styles don't leak in, ours don't out  │
│  • Token manager: auto-refresh at exp − 60s                │
│  • 6 parallel chart queries, abort on filter change        │
│  • Cache-only prefetch in dashboard GET (removes 1 RTT)    │
│  • Theme via CSS variables (host wins)                     │
│  • INR formatting (₹1,23,45,678, compact K/L/Cr)           │
└─────────────────────────────────────────────────────────────┘
```

**Two entry points, one core:**

```bash
npm install noesis-embed
```

```tsx
// React (peer deps: react/react-dom ^19, optional)
import { NoesisDashboard } from 'noesis-embed/react';

<NoesisDashboard
  dashboardId="uuid"
  token={initialToken}
  getToken={() => fetch('/api/noesis-token').then(r => r.json()).then(b => b.token)}
  baseUrl="https://app.usenoesis.dev"
/>;
```

```html
<!-- Web component (bundles React, works anywhere) -->
<script type="module">import 'noesis-embed';</script>
<noesis-dashboard dashboard-id="..." token="..." base-url="https://app.usenoesis.dev"></noesis-dashboard>
```

**Bundle size gate (CI-enforced):**

- `index.js` (web component): **72.7 KB gzipped** — limit 150 KB
- `react.js` (React entry): **12.7 KB gzipped** — limit 40 KB
- ECharts lazy chunk: ~200 KB (loads on demand)

---

## What It Solves: The Complete List

### 1. Tenant Isolation That Can't Be Bypassed

| Layer                   | Mechanism                                                                                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Token**         | HS256 JWT, 15 min max, `aud` = dashboard ID, `tenant_value` claim                                                                                                                    |
| **Mint**          | Server-to-server only. Rejects requests with `Origin` header. API key never touches browser.                                                                                           |
| **Verify**        | `jose` JWT verify → `noesis_embed_authorize()` RPC → rate limits (jti 300/min, tenant 1200/min, key soft 30K/min)                                                                  |
| **Query**         | `createEmbedScope(tenant_value)` builds `tenant_column = $1` as **first** WHERE predicate. Dataset must have `embeddable=true` + `tenant_column` + `tenant_column_type`. |
| **Collation**     | Exact-byte match on all 3 dialects. MySQL: `col = ? AND CAST(col AS BINARY) = CAST(? AS BINARY)`. Postgres: `col = $1 AND col::text COLLATE "C" = $1`.                               |
| **Type coercion** | Dataset save validates `tenant_column_type` against introspected column type. Integer columns reject `'12abc'`.                                                                      |

**Result:** Cross-tenant leaks are impossible by design. The security e2e suite proves it: Acme's token never returns Globex's totals.

### 2. Multi-Dialect SQL Without the Pain

You connect **PostgreSQL, MySQL, or SQL Server** with a read-only user. The query engine handles the rest:

```typescript
// One QuerySpec compiles to three dialects
const spec = {
  datasetId: '...',
  dimensions: [{ field: 'order_date', grain: 'month' }],
  measures: [{ field: 'revenue' }],
  filters: [{ field: 'region', op: 'in', values: ['North', 'South'] }],
  sort: [{ field: 'revenue', dir: 'desc' }],
  limit: 500
};
```

| Feature                         | Postgres                     | MySQL                                   | SQL Server                                  |
| ------------------------------- | ---------------------------- | --------------------------------------- | ------------------------------------------- |
| Date grain                      | `date_trunc('month', col)` | `DATE_FORMAT(col, '%Y-%m')`           | `DATEFROMPARTS(YEAR(col), MONTH(col), 1)` |
| `contains` (case-insensitive) | `col ILIKE ? ESCAPE '\'`   | `LOWER(col) LIKE LOWER(?) ESCAPE '\'` | `LOWER(col) LIKE LOWER(?) ESCAPE '\'`     |
| Row cap                         | `LIMIT 5001`               | `LIMIT 5001`                          | `TOP 5001`                                |
| Read-only txn                   | `BEGIN READ ONLY`          | `START TRANSACTION READ ONLY`         | Relies on verified read-only user           |

**No string-built SQL.** The compiler uses `sql.id(column)` for every identifier. A grep check (`check-no-string-sql.mjs`) fails CI if `sql.raw`, `sql.lit`, or template literals with `${` appear in the query engine.

### 3. Dashboard Builder That Doesn't Require SQL

The console is a visual editor:

1. **Pick a table** (schema browser with 2K table / 20K column cap)
2. **Mark columns** as dimensions/measures (with aggregation, formatting)
3. **Set tenant column** + type (required for embeddable)
4. **Build dashboard** — 12-column grid, 8 chart types, drag-drop layout
5. **Add dashboard filters** (select, multi-select, date range) that map to dataset fields
6. **Preview with tenant picker** — switch tenants, see numbers change
7. **Publish** — freezes `published_spec` (embed reads only this)

**Publish blocking reasons** (all server-side):

- No charts
- Any chart fails to compile
- Any dataset not `embeddable`
- Version conflict on concurrent edits

### 4. Caching That Respects Tenancy

```
Cache key = SHA256(canonicalJson({
  v: 1,
  datasourceId,
  datasourceConfigVersion,  // bumps on secret/config change
  datasetId,
  datasetVersion,           // bumps on schema change
  dialect,
  sql,
  params                    // includes tenant value → per-tenant keys
}))
```

- TTL per dataset (0–86400s, default 600)
- 1 MB serialized result cap
- Cache-only **prefetch** in dashboard GET: compiles all charts, does one `IN (...)` cache lookup, returns hits in `prefetched`. Client skips those queries entirely.
- Housekeeping cron: purges expired, rolls up query logs daily, re-encrypts rotated secrets.

### 5. Theming Without CSS-in-JS

```typescript
const theme = {
  palette: ['#0066CC', '#00AA44', '#FF6600', ...],  // 8 colors
  fontFamily: 'Inter, system-ui, sans-serif',
  surface: '#FFFFFF',
  border: '#E5E7EB',
  fontSize: 13,
  radius: 8,
  // ChartTheme tokens: grid, text, muted, background
};
```

Applied via `style.setProperty('--noesis-*')` inside Shadow DOM. Host CSS variables inherit through the shadow boundary. **No inline `<style>` tags** — CSP friendly. Every color validated against CSS color regex.

### 6. Indian Number Formats Out of the Box

Because we're built in India, for Indian SaaS:

```typescript
// ₹1,23,45,678 (Indian grouping)
// Compact: 1.23 L, 45.67 Cr
// Percent: 12.34%
formatNumber(value, {
  style: 'currency',
  currency: 'INR',
  notation: 'indian',      // or 'international'
  compact: true,
  decimals: 0
});
```

Works in axis labels, tooltips, KPI tiles, data tables.

---

## The Example Host: Proof It Works

We didn't just ship an npm package. We shipped a **working reference implementation**:

```
examples/nextjs-host/
├── app/
│   ├── api/noesis-token/route.ts    // Server-side mint (Node runtime)
│   ├── dashboard/page.tsx           // React SDK
│   └── web-component/page.tsx       // Web component SDK
├── lib/
│   ├── token.ts                     // Mint logic (tenant from cookie only)
│   └── session.ts                   // HMAC-signed httpOnly cookie
└── e2e/tenants.e2e.ts               // Acme vs Globex data differs
```

**Deployed at:** https://nextjs-host.usenoesis.dev (custom domain on Vercel, syd1 region)

**What it proves:**

- Same dashboard, two tenants, different data (Acme: ₹30.5Cr / 20K orders vs Globex: ₹21.6Cr / 18K orders)
- Token minted server-side during SSR → browser saves one round trip
- `getToken` callback auto-refreshes before expiry
- Theme overrides from host CSS (`--noesis-palette-0`, etc.)
- Zero Docker, pure Vercel
- Hosted on `usenoesis.dev` subdomain with automatic GitHub deploys

---

## Performance: Real Numbers from India → Sydney

| Metric                                | Cache Miss | Cache Hit          |
| ------------------------------------- | ---------- | ------------------ |
| **Server `durationMs` p95**   | 207 ms     | 234 ms             |
| **Client `/query/chart` p95** | 1,193 ms   | 963 ms             |
| **First chart on screen p95**   | 2,349 ms   | **1,567 ms** |

**First-chart hit p95 (1.57s) is marginally over our 1.5s target** — measured from India (~420ms RTT to syd1). The waterfall: page load → SDK startup → dashboard GET (prefetch) → KPI paints from cache. Intermittent tails are likely cold starts. We accepted this (Phase 3 gate) and will optimize the waterfall in Phase 4.

**Size gate:** Both SDK entries well under budget. CI fails if they exceed limits.

---

## Security: The Things We Obsessed Over

| Threat                   | Mitigation                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Cross-tenant data leak   | Server-side tenant injection, binary collation, type coercion checks, embed-only datasets require tenant column              |
| SQL injection            | Field allow-list map, `sql.id()` for all identifiers, bound parameters, strict Zod validation, `check-no-string-sql`     |
| SSRF / DNS rebinding     | Resolve all IPs, reject private/link-local/metadata, pin resolved IP, TLS `servername=host`                                |
| Writable datasource user | Read-only verification on every config change (catalog + DDL probe)                                                          |
| Token/key leakage        | API key hashed (SHA256), never logged. JWT signed with `jose`, `alg: HS256` enforced. Keys revocable.                    |
| Origin spoofing          | Exact-match allow-list (20/workspace). Browser sends `Origin`; non-browser can forge it → token is the credential.        |
| Rate limit DoS           | Per-jti (300/min), per-tenant (1200/min), per-key soft (30K/min). Narrow→wide, stop-on-deny. Fail closed (429).             |
| XSS in tooltips          | ECharts formatters HTML-escape. Shadow DOM doesn't isolate scripts.                                                          |
| CSS injection            | Theme values validated (color regex, fontFamily regex, radius 0–24). Applied via `style.setProperty`, never string-built. |

**Security reviewer sign-off:** Required for all migrations, query engine, auth, embed tokens, datasources. Phase 3 migrations: FAIL → PASS round 2 → PASS round 3.

---

## What We Deferred (And Why)

| Feature                       | Phase | Reason                                                          |
| ----------------------------- | ----- | --------------------------------------------------------------- |
| Custom-SQL datasets           | 3.x   | `node-sql-parser` dialect coverage + security review needed   |
| Iframe embed mode             | Later | No demand yet; `frame-ancestors 'none'` for now               |
| Wildcard origins              | Later | Exact origins only — defense in depth                          |
| Per-key dashboard scoping     | Later | One key mints for any dashboard in workspace                    |
| Row-level rules beyond tenant | Later | Fixed filters + tenant column covers 90% of cases               |
| SSO pass-through              | Later | Host manages auth; we only need `userId` (opaque) in token    |
| Usage/billing UI              | Later | Manual UPI QR + UTR proof for now (`noesis_payment_requests`) |

---

## The Package: `noesis-embed@0.1.0`

```bash
npm view noesis-embed@0.1.0
```

```
name: noesis-embed
version: 0.1.0
license: Apache-2.0
unpackedSize: 1.7 MB
dist-tags: { latest: '0.1.0' }
dependencies: { echarts: '6.1.0' }
peerDependencies: { react: '^19', react-dom: '^19' } (optional)
exports: { ".", "./react", "./theme-defaults", "./package.json" }
```

**Published from GitHub Actions** with npm trusted publishing (OIDC, no token stored). Tag: `embed-v0.1.0`.

**Note:** We wanted `@noesis/embed` but the `@noesis` npm scope belongs to an unrelated user. So it's unscoped `noesis-embed`.

---

## What's Next (Phase 4+)

1. **Atlas integration** — Embed real-estate market maps alongside dashboards
2. **Scheduled reports** — Email/Slack PDF snapshots per tenant
3. **Custom-SQL datasets** — For the 10% of cases that need a `JOIN` or `HAVING`
4. **Performance waterfall** — Batch chart queries, reduce first-chart RTT
5. **More dialects** — BigQuery, Snowflake, ClickHouse connectors
6. **Partner embeds** — White-label for agencies/resellers

---

## The TL;DR

**noesis-embed solves embedded analytics for B2B SaaS by:**

✅ **Handling multi-tenancy correctly** — token-based, server-enforced, binary-collation-safe
✅ **Supporting your database** — Postgres/MySQL/SQL Server with read-only users
✅ **Giving you a visual builder** — no SQL, no YAML, drag-drop dashboards
✅ **Shipping a tiny SDK** — 73 KB (web component) / 13 KB (React) gzipped
✅ **Looking like your product** — Shadow DOM, CSS variable theming, INR formats
✅ **Running on Vercel** — no Docker, no long-running servers, fluid compute
✅ **Being auditable** — query logs, cache stats, rate limits, all per-tenant

**Try it:** `npm install noesis-embed` → [Quickstart](https://app.usenoesis.dev/docs/embed/quickstart) → [Live Demo](https://nextjs-host.usenoesis.dev) → [Example Host Code](https://github.com/usenoesis/Noesis/tree/main/examples/nextjs-host)

---

*Built by the Noesis team. We're a multi-product studio: Lineage (SQL lineage CLI), Embed (this), Atlas (real-estate maps), Terra (location data), Patchwire (API change PRs), Tandem (shared AI sessions), Nook (hosting for 1–10 user apps).*

*Clarity, built.*
