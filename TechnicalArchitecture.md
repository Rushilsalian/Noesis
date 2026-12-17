# Noesis — Technical Architecture

> Version 0.3 · Studio Scope: Lineage by Noesis, Embed by Noesis, Atlas by Noesis (plus Terra, Patchwire, Tandem, Nook in Early access)
> Hosting: Vercel (apps + functions) · Database: shared Supabase Postgres · No Docker anywhere

---

## 1. Product map and shared engine

```
                         ┌────────────────────────────────────────┐
                         │ packages/charts   (ECharts + React)    │  one visual language
                         │ packages/shared   (Zod contracts)      │
                         │ packages/db       (Supabase client,    │
                         │                    generated types)    │
                         └───────────┬────────────┬──────────┬────┘
                                     │            │          │
        ┌────────────────────────────▼──┐  ┌──────▼──────┐  ┌▼─────────────────────┐
        │ Lineage by Noesis             │  │ Embed       │  │ Atlas by Noesis      │
        │ tools/lineage-cli (Python)    │  │ by Noesis   │  │ apps/atlas (Next.js) │
        │  → lineage.json (local)       │  │ apps/web    │  │ maps + trends        │
        │ apps/web /lineage viewer      │  │ console +   │  │ PostGIS              │
        └───────────────────────────────┘  │ query API   │  └──────────────────────┘
                                           │ packages/   │
                                           │  embed-sdk  │
                                           │  query-     │
                                           │  engine     │
                                           └─────────────┘
```

Build order: **Lineage → Embed → Atlas**. Lineage is the fastest to ship and builds the brand. Embed creates the shared chart engine and platform. Atlas is a vertical product on top of the same engine.

---

## 2. Platform constraints

| Constraint | Consequence |
|---|---|
| **Vercel only, no Docker** | All server code runs as Vercel Functions (Node.js runtime) via Next.js route handlers. Scheduled work uses Vercel Cron Jobs. No long-lived processes. **One approved exception (founder, 2026-12-10):** the Python 3.12 function `apps/lineage/api/lineage_parse.py` parses a catalog snapshot for hosted Lineage scans. It is stateless, HMAC-authenticated, reads and writes only signed Storage URLs, and never touches a customer database or credentials (spec `docs/specs/lineage-platform.md` §5.3). |
| **Shared Supabase project** | Every Noesis object is prefixed `noesis_` (tables, types, functions, triggers, policies, indexes). Storage buckets use `noesis-` prefix. Noesis migrations never touch non-prefixed objects. |
| **Shared `auth.users`** | Users of other projects exist in the same auth table. Access to Noesis is granted only through `noesis_workspace_members`. |
| **Serverless limits** | Function timeouts and memory vary by Vercel plan: design every request to finish well under the limit, cache aggressively, and split long jobs into small batches. |
| **No fixed outbound IP by default** | Customers whose databases allow-list IPs need either a Vercel static-IP option (check current plan availability) or a read replica exposed with TLS and strong credentials. Document both in onboarding. |

---

## 3. Repository layout

```
noesis/
├── apps/
│   ├── web/                 Next.js (App Router): console (Embed), admin
│   ├── atlas/               Next.js: Atlas by Noesis
│   ├── lineage/             Next.js: Lineage app (lineage.usenoesis.dev) + one Python parse function
│   └── main-site/           Next.js: marketing site
├── packages/
│   ├── charts/              React chart components on Apache ECharts
│   ├── embed-sdk/           npm package: <NoesisDashboard/> + <noesis-dashboard> web component
│   ├── query-engine/        dataset → SQL compiler (Kysely), connectors, tenant filters, cache
│   ├── db/                  Supabase clients (browser/server/service), generated types
│   └── shared/              Zod schemas: dataset, query spec, embed token, lineage graph
├── tools/
│   ├── lineage-cli/         Python 3.12, uv, sqlglot; drivers as extras → PyPI noesis-lineage
│   ├── lineage-mcp/         stdio MCP server → PyPI noesis-lineage-mcp
│   └── vscode-lineage/      VS Code extension (offline impact for the open file)
├── supabase/
│   └── migrations/          SQL migrations (noesis_ prefix only)
├── docs/ prompts/ .claude/
├── CLAUDE.md
└── turbo.json, pnpm-workspace.yaml
```

Vercel: one Vercel project per app (`noesis-web`, `noesis-atlas`, `noesis-lineage`, `noesis-site`), each with its root directory set to the app folder. Preview deployment per pull request.

---

## 4. Lineage by Noesis

### 4.1 Flow
```
uvx noesis-lineage scan --server ... --database ...
   │  (runs on the user's machine; credentials never leave it)
   ├─ read sys.objects, sys.sql_modules, sys.sql_expression_dependencies, sys.foreign_keys
   ├─ parse each module with sqlglot (dialect "tsql")
   ├─ build graph: nodes (table, view, proc, function) + edges (reads, writes, calls, fk)
   └─ write lineage.json  (+ optional self-contained lineage.html)
        │
        ▼
apps/lineage (lineage.usenoesis.dev)
                   → open lineage.json locally in the browser (no upload, free)
                   → optional "Share": upload to Supabase Storage bucket `noesis-lineage`
                     + row in noesis_lineage_reports (private | unlisted | public)
```

**Hosted scans (opt-in, plan-limited; spec `lineage-platform.md`).** The user saves a datasource (encrypted like Embed's) and accepts a versioned notice. Node route handlers read the catalog with the query-engine connectors (read-only, timeouts, caps) and store a catalog snapshot in Storage. The Python parse function turns the snapshot into `lineage.json`. The catalog is deleted within an hour; the graph is kept for the plan's retention.

**Pricing.** The CLI, MCP server and VS Code extension are free (Apache-2.0). The Lineage app is paid with a free tier: plans live in `PRODUCT_PLAN_CATALOG.lineage`, are bought through `noesis_payment_requests`, and are enforced server-side by one entitlement function.

### 4.2 Graph format (`packages/shared/lineage.ts`, versioned)
- `nodes[]`: `id`, `type` (`table|view|procedure|function`), `schema`, `name`, `columns?`, `rowCount?`, `parseStatus` (`ok|partial|failed`), plus the v1 fields added in Phase 1 (see `packages/shared/src/lineage.ts` and `packages/shared/schema/lineage-graph.v1.schema.json`, the source of truth)
- `edges[]`: `from`, `to`, `kind` (`reads|writes|calls|fk`), `columns?`
- `rules[]` per procedure: extracted `WHERE` filters, joins, aggregations
- `meta`: tool version, scanned_at, server version hash (no server name unless the user opts in)

### 4.3 Parsing approach
- Primary: sqlglot `tsql`. Statement-level: `SELECT/INSERT/UPDATE/DELETE/MERGE/EXEC`.
- Dynamic SQL (`EXEC(@sql)`, `sp_executesql`) is flagged `partial` with the reason.
- Fallback: dependency info from `sys.sql_expression_dependencies` when parsing fails.

### 4.4 Viewer
- Graph rendering: React Flow (or Cytoscape.js) with ELK auto-layout; ECharts for side panels.
- Large graphs (> 2,000 nodes): cluster by schema, progressive expansion, web-worker layout. Phase 7 adds a WebGL overview (sigma.js + graphology) for up to 20,000 nodes, with React Flow kept for neighbourhoods.
- Viewer works entirely client-side for local files.

---

## 5. Embed by Noesis

### 5.1 Request flow
```
SaaS backend ──POST /api/v1/embed-tokens (API key)──► Noesis (Vercel Function)
                                                     returns short-lived JWT:
                                                     { ws, dashboard_id, tenant_value,
                                                       allowed_filters, exp ≤ 15 min }
SaaS frontend: <NoesisDashboard token={jwt} theme={...}/>
      │
      ▼
GET  /api/v1/embed/dashboards/:id     (verify JWT → layout + chart specs)
POST /api/v1/embed/query              (verify JWT → compile → tenant filter → cache → execute)
```

### 5.2 Query engine (`packages/query-engine`)
1. Load dataset (measures, dimensions, default filters, `tenant_column`).
2. Validate the chart's `query_spec` (Zod) against the dataset: only known fields, allowed aggregations, `limit ≤ 5,000`.
3. Compile with **Kysely** for the datasource dialect (`postgres | mysql | mssql`). Values are always bound parameters.
4. **Inject the tenant filter** `tenant_column = :tenant_value` from the verified token. A dataset without `tenant_column` cannot be embedded. The console may preview one picked tenant or, explicitly, all tenants (`console_all`); the embed path can never request all tenants.
5. Cache lookup: `cache_key = sha256(datasource_id, datasource.config_version, dataset_id, dataset.version, dialect, compiled_sql, params)` in `noesis_query_cache` (workspace-scoped).
6. Execute through the connector with a statement timeout (default 10 s) and a row cap enforced while streaming (5,000 + 1 to detect truncation). Postgres/demo run in `BEGIN READ ONLY`.
7. Log to `noesis_query_log` (tenant value hashed, never stored raw), count usage in `noesis_usage_events`.

### 5.3 Connectors
| Type | Driver | Notes |
|---|---|---|
| PostgreSQL | `pg` | `statement_timeout` per query, SSL required |
| MySQL | `mysql2` | `MAX_EXECUTION_TIME` hint, SSL |
| SQL Server | `mssql` (tedious) | request timeout, `encrypt: true` |
| Demo (built-in) | `pg` | `NOESIS_DEMO_DATABASE_URL`, role `noesis_demo_reader`, CA-pinned TLS; datasets pinned to `public.noesis_demo_customers` / `public.noesis_demo_orders` (contract, route, engine and DB trigger) |

- All connectors run in the **Node.js runtime** (not Edge).
- Connections are created per invocation with small pools and closed or reused within the warm instance; caching keeps load on customer databases low.
- Credentials: AES-256-GCM encrypted with `NOESIS_ENCRYPTION_KEY` (Vercel env), stored in `noesis_datasources.secret_ciphertext`, key version tracked for rotation. Decrypted only inside the query function.
- Setup requires a **read-only database user**; the connection test verifies it per dialect (catalog/privilege allow-lists, plus a rolled-back write attempt where supported) and rejects writable users.
- An SSRF guard resolves and pins the target IP and blocks private, loopback, link-local and metadata ranges (every hop, including MSSQL redirects). `NOESIS_ALLOW_PRIVATE_DATASOURCES=1` relaxes it for local `pnpm dev` only.

### 5.4 Custom SQL datasets
**Deferred to Phase 3.x** (user decision, Phase 2 spec Q3). Phase 2 datasets are table/view + allow-listed fields only. Planned design:
- Allowed only for workspace editors, wrapped as a subquery: `SELECT … FROM (<custom sql>) AS noesis_src`.
- Rejected unless it parses as a single `SELECT` (node-sql-parser, evaluate dialect coverage) and passes a deny-list (`;`, DDL/DML keywords, `EXEC`, `INTO`).
- The read-only database user remains the real guarantee.

### 5.5 Console (apps/web)
- Custom email-code sign-in (`@noesis/auth` 6-digit code + one-click link over `@noesis/mail` SMTP; shared `HttpOnly` cookie on `NOESIS_COOKIE_DOMAIN`), workspace switcher, members and roles.
- Datasources (test connection, schema browser), dataset editor (pick table/SQL, mark measures/dimensions, tenant column), dashboard builder (grid layout, chart picker, filters), embed settings (API keys, allowed origins, theme), billing (manual UPI QR + UTR proof submission) & usage page.

### 5.6 Embed SDK (`noesis-embed`)
- React component and a framework-agnostic web component built from the same source.
- Theme tokens (colours, font, radius), locale, number format (INR lakh/crore support).
- Renders inside a Shadow DOM for style isolation; talks only to Noesis API with the token.
- Bundle budget: < 150 KB gzipped excluding ECharts (ECharts loaded with only used modules).

---

## 6. Atlas by Noesis

Spec: `docs/specs/atlas.md`. MVP scope: MMR (Mumbai Metropolitan Region) only.

### 6.1 Data pipeline
```
Vercel Cron (daily 01:15 UTC) → GET /api/cron/atlas/osm   (CRON_SECRET checked)
   → approved-source guard (code) → noesis_atlas_ingest_begin   (refuses if blocked / paused / running)
   → fetch recent Overpass MMR changes (`newer`)
   → noesis_atlas_upsert_projects: normalise allow-listed OSM tags, content-hash, micro-market assignment
     (ST_Contains on the point, else locality / village / pincode aliases)
   → noesis_atlas_ingest_finish (counts, cursor, error_code)   → noesis_atlas_ingest_runs
Local scripts (service role, `tsx --conditions=react-server`), never on Vercel:
   pnpm atlas:backfill --source osm [--file <pbf-path>]
   pnpm atlas:load-boundaries [--dry-run]      pnpm atlas:load-hpi [--fetch] [--dry-run]
   pnpm atlas:grant --workspace <uuid> --plan atlas|all|free --operator <name>
```
- **Approved-source guard, two layers:** the ingest code checks `status = 'approved'`, and the trigger `noesis_atlas_require_approved_source()` rejects inserts into every Atlas data table and `noesis_atlas_ingest_runs` for a non-approved source.
- **Zero RERA dependency:** `maharera` was retired and blocked on 2026-12-04; its fetcher and cron were removed.
- **Gates refuse, they never pause:** guard, paused or already-running checks stop a run before it begins. Only blocking responses (`401/403/429` or `robots.txt` blocks) set `paused_at`; transient upstream errors (`upstream_unavailable`) record `status = 'error'` without pausing `osm`.

### 6.2 Data rules
- **No source is ingested until `noesis_atlas_sources` records its `status`, `licence` terms, `terms_url` and `attribution`** and the terms permit the use. `status`/`licence` change only through a reviewed migration; `service_role` can write only `last_ingested_at` and `paused_at`. Do not scrape portals whose terms forbid it.
- Sources: `osm` (ODbL 1.0), `data_gov_in` (GODL), `rbi_hpi` approved; `maharera` and `igr_mh` **blocked** (no ingestion modules exist).
- **No personal data:** mapper usernames and individual names are never stored; `developer` holds an operator name only for organisational/authority hubs (`promoter_type = 'authority'`).
- **No price figures.** Trends are OpenStreetMap-derived (mapped features, tagged flats, dated starts); `data.gov.in` / RBI HPI is shown as raw city-level context only.
- Every displayed figure carries `source`, `as_of` date and attribution. Verbatim source names and attributions are exempt from the UI wording ban.

### 6.3 Map stack
- MapLibre GL JS with the OpenFreeMap `liberty` vector basemap (no key; OSM attribution shown).
- Micro-market polygons served as simplified GeoJSON (`geom_display`, `ST_SimplifyPreserveTopology`); no `ST_AsMVT` tiles.
- Boundaries are hand-traced from OSM (ODbL) and published in `data/atlas/micromarkets` with an ODbL notice; loaded by `pnpm atlas:load-boundaries` with a `boundary_version`.
- `/map` server-renders the initial shapes and summary; the client refetches only on filter changes.
- Charts (trends, comparisons) via `packages/charts`.

### 6.4 Access
- Atlas tables are server-only (RLS on, no policies, no client grants); functions execute as `service_role` only.
- Atlas access = workspace member (any role) **and** `noesis_workspaces.plan in ('atlas','all')` (defined only in `noesis_atlas_access`). The plan is set by `pnpm atlas:grant --operator <name>` (audit row `workspace.plan_change`); there is no UI.
- Every route: no session → 401; non-member → 404 `not_found` (plan state does not leak); member without plan → 403 `atlas_plan_required`. A per-user rate limit (120/min, `noesis_rate_limit_hit`) runs concurrently with the access check.

---

## 7. Database (Supabase Postgres)

Migration: `supabase/migrations/20261201000000_noesis_core.sql` (tested on Postgres 16 with PostGIS stubbed).

### 7.1 Naming rules
| Object | Pattern | Example |
|---|---|---|
| Table | `noesis_<name>` | `noesis_dashboards` |
| Product-specific table | `noesis_<product>_<name>` | `noesis_atlas_projects` |
| Enum type | `noesis_<name>` | `noesis_member_role` |
| Function | `noesis_<verb>_<noun>` | `noesis_is_member` |
| Trigger / index / policy | `noesis_<table>_<purpose>` | `noesis_charts_dashboard_idx` |
| Storage bucket | `noesis-<name>` | `noesis-lineage` |

### 7.2 Tables
| Table | Purpose | Client access (RLS) |
|---|---|---|
| `noesis_users` | Noesis accounts (migrated preserving UUIDs from `auth.users`) | self read (`noesis_app`) |
| `noesis_auth_codes` | Hashed 6-digit codes & single-use sign-in links | server only |
| `noesis_sessions` | Hashed `web` and `cli` sessions with sliding/revocable expiry | server only |
| `noesis_payment_requests` | UPI QR payment requests, UTR, proof path, review status | members read (`noesis_app`); writes server-only |
| `noesis_subscriptions` | Workspace subscriptions per product (`upi_manual` \| `razorpay_legacy`) | members read (`noesis_app`); writes server-only |
| `noesis_admin_actions` | Single-use hashed admin Approve/Reject confirmation tokens | server only |
| `noesis_workspaces` | Tenants of Noesis | members read, admins update (`noesis_app`) |
| `noesis_workspace_members` | User ↔ workspace with role | members read |
| `noesis_api_keys` | Hashed server keys for embed tokens | server only |
| `noesis_datasources` | Customer DB configs + encrypted secrets; type `postgres|mysql|mssql|demo` (immutable), `config_version` | server only |
| `noesis_datasets` | Semantic layer: measures, dimensions, tenant column, `embeddable`, cache TTL | members read; writes via route handlers only |
| `noesis_dashboards` | Layout, filters, publish state, frozen `published_spec` | members read; writes via route handlers only |
| `noesis_charts` | Chart query spec + viz options (`workspace_id`, composite FKs) | members read; writes via route handlers only |
| `noesis_query_cache` | Cached results with expiry | server only |
| `noesis_query_log` | Every query (tenant hashed) | server only |
| `noesis_query_log_daily` | Daily rollup of the query log | server only |
| `noesis_demo_customers`, `noesis_demo_orders` | Multi-tenant demo data | server only; read by `noesis_demo_reader` |
| `noesis_usage_events` | Billing and limits | server only |
| `noesis_audit_log` | Admin actions | server only |
| `noesis_lineage_reports` | Shared lineage graphs | owner all, public read if public |
| `noesis_atlas_sources` | Data sources + licence terms; `slug`, `status` (`approved|blocked`), `terms_url`, `attribution`, `approved_on`, `approval_note`, `paused_at` | server only; `service_role` updates `last_ingested_at`, `paused_at` only |
| `noesis_atlas_micromarkets` | Polygons (PostGIS): `geom`, `geom_display`, `label_point`, `district`, `boundary_version`, `source_id` | server only |
| `noesis_atlas_projects` | MahaRERA projects (points): `registration_date`, `completion_date_original`, `possession_date`, `district`/`taluka`/`village`/`locality`/`pincode`, `match_method`, `promoter_type`, `content_hash` | server only |
| `noesis_atlas_locality_aliases` | Locality / village / pincode → micro-market (duplicate keys = ambiguous) | server only |
| `noesis_atlas_city_hpi` | RBI city HPI, raw quarterly `index_value` + `base_period` | server only |
| `noesis_atlas_transactions` | Reserved; empty (no licensed price source) | server only |
| `noesis_atlas_ingest_runs` | Ingestion history: `trigger`, `rows_*` counts, `cursor`, `error_code`; one `running` per source | server only |

### 7.3 Access patterns
- **Browser:** Talks exclusively to Next.js routes, Server Components, and Server Actions over same-origin requests with `HttpOnly; Secure; SameSite=Lax` session cookies (`NOESIS_COOKIE_DOMAIN`). No browser Supabase client or anon key is shipped.
- **User-scoped DB queries:** Executed inside a Postgres transaction (`pg` pool via `@noesis/db/rls`) that runs `set local role noesis_app; select set_config('noesis.user_id', $1, true);` so RLS enforces workspace membership even if app code has a bug.
- **Server internals (auth, cron, storage, platform-admin):** Service-role client (`@noesis/db/service`), strictly server-only with explicit checks.
- **Types:** `supabase gen types typescript --project-id <id>` → `packages/db/src/types.ts`, filtered to `noesis_` objects.
- **Housekeeping:** Vercel Cron deletes expired `noesis_query_cache` rows, rolls up `noesis_query_log`, expires unpaid `noesis_payment_requests` (48 h), runs subscription `active → grace (3 d) → expired` transitions + 7d/1d renewal reminders, and purges `noesis-payment-proofs` older than 180 days.

---

## 8. API surface (v1)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/v1/embed-tokens` | API key | Mint embed JWT |
| GET | `/api/v1/embed/dashboards/:id` | Embed JWT | Dashboard layout + chart specs |
| POST | `/api/v1/embed/query` | Embed JWT | Run one chart query |
| GET/POST | `/api/v1/datasources` | Session (editor) | List / create datasources (incl. built-in demo) |
| GET/PATCH/DELETE | `/api/v1/datasources/:id` | Session (editor) | Read / update config or password (type immutable) / delete |
| POST | `/api/v1/datasources/:id/test` | Session (editor) | Test connection + read-only check |
| GET | `/api/v1/datasources/:id/schema` | Session (editor) | Browse tables/columns |
| GET/POST | `/api/v1/datasets` | Session (member / editor) | List / create datasets |
| GET/PATCH/DELETE | `/api/v1/datasets/:id` | Session (member / editor) | Read / update (optimistic `version`) / delete |
| GET | `/api/v1/datasets/:id/tenants` | Session (editor) | Distinct tenant values for the preview picker |
| GET/POST | `/api/v1/dashboards` | Session (member / editor) | List / create dashboards |
| GET/PATCH/DELETE | `/api/v1/dashboards/:id` | Session (member / editor) | Read / update / delete |
| POST, PATCH/DELETE | `/api/v1/dashboards/:id/charts`, `…/charts/:chartId` | Session (editor) | Chart CRUD |
| PUT | `/api/v1/dashboards/:id/layout` | Session (editor) | Save grid layout |
| POST | `/api/v1/dashboards/:id/publish`, `…/unpublish` | Session (editor) | Freeze / clear `published_spec` |
| POST | `/api/v1/query/preview` | Session (editor) | Run a query from the builder |
| POST | `/api/v1/query/chart` | Session (member) | Run a saved chart's query |
| POST | `/api/v1/lineage/reports` (+ `/:id`, `/:id/complete`, `/by-slug/:slug`) | Session / CLI token | Shared lineage reports |
| POST/GET/DELETE | `/api/v1/cli/device*`, `/api/v1/cli/tokens*` | Session / device code | Lineage CLI device login and tokens |
| GET | `/api/v1/atlas/micromarkets?workspaceId=` | Session + Atlas plan | Simplified GeoJSON shapes |
| GET | `/api/v1/atlas/micromarkets/summary?workspaceId=&from=&to=&statuses=` | Session + Atlas plan | Per-micro-market counts for the choropleth |
| GET | `/api/v1/atlas/micromarkets/:id/projects?workspaceId=&…&after=` | Session + Atlas plan | Project list page (≤ 50, keyset) |
| GET | `/api/v1/atlas/trends?workspaceId=&ids=&from=&to=&statuses=` | Session + Atlas plan | Monthly series, 1–4 micro-markets |
| GET | `/api/v1/atlas/context/hpi?workspaceId=` | Session + Atlas plan | `data.gov.in` / RBI HPI raw series (context) |
| GET | `/api/cron/atlas/osm` | `CRON_SECRET` | Daily OSM MMR incremental sync (01:15 UTC) |
| GET | `/api/cron/db-health` | `CRON_SECRET` | Daily Supabase keep-alive read (web, atlas, lineage, main-site) |
| GET | `/api/cron/*` | `CRON_SECRET` | Scheduled jobs |

Atlas caching: shapes and HPI `private, no-cache` with a content-hash `ETag` (304 only after the access check); summary, projects and trends `private, max-age=60`. Atlas routes run on Node.js with `maxDuration` 10 s (cron 60 s).

All request and response bodies are Zod schemas in `packages/shared`.

---

## 9. Security

- **Tenant isolation (Embed):** tenant filter injected server-side from a signed token; never accepted from the client body. Tested with cross-tenant attack cases.
- **Embed tokens:** HS256 signed with `NOESIS_EMBED_SIGNING_KEY`, ≤ 15 min expiry, audience = dashboard id, optional allowed origins checked against `Origin`.
- **API keys:** shown once, stored as SHA-256 hash with prefix for lookup.
- **Secrets:** only in Vercel environment variables; never in the repo or logs. Service-role key never shipped to the browser.
- **Customer databases:** read-only user required and verified; statement timeouts; row caps; no raw result logging.
- **Auth & Sessions:** 6-digit email codes (HMAC-SHA256 with `NOESIS_AUTH_PEPPER`, 10-min expiry, single-use, 5-attempt lockout, 60 s cooldown, rate-limited, no account enumeration); 32-byte random session tokens hashed at rest in `noesis_sessions`; `HttpOnly; Secure; SameSite=Lax` cookie across `NOESIS_COOKIE_DOMAIN`; origin checks on all state-changing requests.
- **Payments & Approvals:** UPI amounts computed strictly server-side from product plan config; duplicate UTRs rejected; proofs restricted to JPG/PNG/PDF ≤ 5 MB in private `noesis-payment-proofs` bucket (180-day retention); email approval links open a `POST`-only confirmation page requiring `requirePlatformAdmin()` and single-use `noesis_admin_actions` tokens.
- **Shared Supabase:** Noesis migrations touch only `noesis_` objects; `anon` and `authenticated` roles are revoked on all Noesis tables; `noesis_app` has `NOBYPASSRLS` and least-privilege grants.
- **Headers:** CSP (`connect-src 'self'` without Supabase endpoints), frame-ancestors controlled per workspace for embeds, HSTS.
- **Rate limits:** per API key, per token, and per IP/email (`noesis_rate_limits` / `noesis_auth_codes`).

---

## 10. Observability and quality

- Vercel logs + structured JSON logging (`pino`), request id per call.
- Error tracking: Sentry (free tier) for apps and functions.
- Product metrics from `noesis_query_log` and `noesis_usage_events`: p95 query latency, cache hit rate, error rate per datasource.
- Tests: Vitest (unit), Playwright (console + SDK e2e), pytest (lineage CLI), SQL tests for RLS (run against a Supabase branch or dev project).
- Performance budgets: embed dashboard first chart < 1.5 s on cache hit, < 4 s on miss; Atlas map interactive < 3 s.

---

## 11. Environments

| Env | Vercel | Supabase |
|---|---|---|
| Local dev | `pnpm dev` (Next.js) | the shared dev project (no local Supabase, since that needs Docker) |
| Preview | per-PR deployments | dev project (or Supabase branch if available on your plan) |
| Production | `main` branch | production project |

Migrations are applied with `supabase db push` against the linked remote project after review. Never edit production schema by hand.

---

## 12. Open-source components (verify licences before release)

| Area | Choice |
|---|---|
| Charts | Apache ECharts |
| Graph | React Flow + ELK.js, or Cytoscape.js |
| Maps | MapLibre GL JS, PMTiles |
| SQL building | Kysely |
| SQL parsing | sqlglot (CLI), node-sql-parser (custom SQL checks) |
| Validation | Zod |
| Monorepo | pnpm workspaces + Turborepo |
| Tests | Vitest, Playwright, pytest |

---

## 13. Key risks

| Risk | Mitigation |
|---|---|
| Customer DB reachable from Vercel only via open internet | TLS, read-only user, IP allow-list options, recommend read replica |
| Function timeouts on slow queries | Statement timeouts, caching, pre-aggregation tables in customer DB (documented) |
| Cross-tenant data leak | Server-side tenant injection, embed-only datasets require tenant column, attack test suite |
| Atlas data licensing | Licence recorded per source before ingestion; legal review gate in Phase 5 |
| Shared Supabase noisy neighbour | Indexes, cache table cleanup, query log roll-ups; move to dedicated project when revenue allows |
| Lineage parser gaps on dynamic SQL | Partial status + dependency fallback, shown honestly in the viewer |
