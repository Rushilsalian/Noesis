# Spec — Phase 7 Lineage platform (lineage.usenoesis.dev)

> Status: REVISED with founder decisions 2026-12-10 (§12); open items are final prices and DNS only · Author: architect · Branch: `feat/lineage-platform` (one branch, one commit series per milestone)
> Inputs: `CLAUDE.md`, `TechnicalArchitecture.md` §2/4/5/7/9, `docs/handoffs/INDEX.md` + `phase-5.1-handoff.md`, specs `lineage.md`, `column-lineage-impact.md`, `postgres-lineage.md`, `mcp-and-skills.md`, `warehouse-connectors.md`, `custom-auth-upi.md`, `embed-core.md` §4; `packages/shared/src/billing.ts`.
> Length note: over 2 pages because one phase covers eleven milestones; sections are decision-only.

## 1. Goal and non-goals
**Goal:** a dedicated Lineage app at `lineage.usenoesis.dev` (`apps/lineage`, Vercel project `noesis-lineage`) that absorbs the `/lineage` viewer from `apps/web`. It is a **paid product with a limited free tier**. The CLI (`noesis-lineage`), MCP server (`noesis-lineage-mcp`) and VS Code extension stay **free and open source (Apache-2.0)**, and the local CLI stays the default, private option. The phase adds:
- diff, merge and unused analysis
- scans of `.sql` files and dbt projects
- three new CLI dialects
- column lineage through variables and parameters
- 20k-node graphs
- opt-in hosted scans
- the MCP on PyPI
- a VS Code extension

Versions: CLI `0.2.0`, MCP `0.2.0`.

**Non-goals:**
- Google/OAuth sign-in.
- Hosted Oracle, BigQuery or ClickHouse scans. Oracle is CLI-only because there is no Node connector.
- Executing dynamic SQL.
- dbt-core as a dependency, or Jinja rendering.
- A published composite GitHub Action (an example workflow only).
- A remote MCP.
- Telemetry in the CLI, MCP or extension.
- Graph schema v2.
- Payment methods other than manual UPI.

## 2. Milestones (ordered; each one is independently testable and committable)
| # | Milestone | Depends on |
|---|---|---|
| M1 | Contracts (§3) + docs: CLAUDE.md (rule 2 exception, rule 7 and the product list now include Lineage app plans) and TA §2/§3/§4/§8 | — |
| M2 | `apps/lineage` shell: viewer, `/s/[slug]`, docs, sign-in, CLI device pages, share API moved, redirects and links (§5.1); Vercel project created | M1 |
| M3 | `diff`, `merge`, `unused` in the CLI + TS analysis + app Compare view and Unused panel + GitHub Action example | M1 |
| M4 | `scan-files` (.sql) and `scan-dbt` (manifest.json or models dir) | M1 |
| M5 | CLI dialects (MySQL/MariaDB, Oracle, Snowflake) + `pyodbc` moved to the `[mssql]` extra | M1 |
| M6 | Column lineage through variables, parameters and EXEC/CALL | M1 |
| M7 | **Billing and plans** (§6): catalog entry, entitlement function, `/pricing` + workspace billing UI, payment flow extracted to `packages/billing` | M2 |
| M8 | Hosted scans: Python spike (go/no-go), migration, datasource reuse, Node catalog readers, Python parse function, plan limits, cron (§5.3) | M5, M7 |
| M9 | Large graphs: 20k nodes in a WebGL overview with level of detail | M2 |
| M10 | `noesis-lineage-mcp` on PyPI + `lineage_diff`, `lineage_merge`, `lineage_unused`, `lineage_scan_files` | M3, M4 |
| M11 | VS Code extension `tools/vscode-lineage` | M3, M4 |

## 3. Contracts (`packages/shared`, fullstack; Python mirrors in `validate.py`)
**Graph schema stays `schemaVersion: 1` and changes are additive only** (optional fields and new enum values). Everything ships in one release: CLI 0.2.0 with its bundled viewer, plus the app. CLI ≤ 0.1.x rejects graphs that use the new values in `render`, and the README says so. Regenerate both JSON Schema copies with `gen:lineage-schema` (the CI drift check already exists).

**Graph fields**
- `LineageNodeType` + `'script'`: a `.sql` file with DML but no `CREATE`. Id: `[~files].[<posix relative path, lower-case>]`, which the id regex already allows.
- `LineageNode` adds:
  - `database?` and `server?`: set by `merge` from user-given alias text, never read from the server.
  - `origin?: 'catalog'|'ddl'|'inferred'|'dbt'`.
  - `source?: {file ≤ 1024, line ≥ 1}`.
  - `parameters?: {name, dataType?, mode: 'in'|'out'|'inout'}[] ≤ 2100`.
- `ParseIssueCode` + `jinja_unrendered | redefined | definition_unavailable | unsupported_language | variable_unresolved | driver_missing`.
- `ColumnLineageEdge` + `fromRole?`/`toRole?: 'column'|'parameter'` (default `column`) and `via?: string[] ≤ 16`. Each `via` entry is a `<nodeId>:<@var>` hop, in order. `ColumnEdgeKind` is unchanged.
- `LineageMeta` adds:
  - `dialect?: 'tsql'|'postgres'|'mysql'|'oracle'|'snowflake'|'ansi'`.
  - `inputKind?: 'catalog'|'files'|'dbt'|'merge'|'hosted'`.
  - `sources?: {alias, dialect, databaseHash, toolVersion, scannedAt, objectCount}[] ≤ 64`. In a merged graph, `databaseHash` is the sha256 of the sorted input hashes and `objectCounts` are summed.

**New contract files**
- **`lineage-diff.ts`**: `LineageDiff = {diffVersion: 1, a, b: {databaseHash, scannedAt, toolVersion}, summary, nodes: {added, removed, changed: {id, fields: ('type'|'parseStatus'|'columns'|'sql'|'parameters')[]}[]}, edges: {added, removed, changed}, columnEdges: {added, removed}, rules: {added, removed}, findings: {code: 'removed_with_dependents'|'new_parse_failure'|'new_unresolved_reference', id, dependents ≤ 50}[]}`.
  - Identity keys: node `id`; edge `id`; column edge `fromNode|fromColumn|toNode|toColumn`; rule `nodeId|kind|sha256(sql)[:16]`.
  - Arrays are sorted, so output is byte-stable.
- **`lineage-unused.ts`**: `LineageUnusedReport = {reportVersion: 1, items: {id, category: 'table_unread'|'table_write_only'|'view_unread'|'procedure_uncalled'|'function_uncalled'|'broken_reference', missing?, confidence: 'high'|'low', reason}[], summary}`.
- **`lineage-catalog.ts`**: `CatalogSnapshot`, a Zod mirror of `catalog/snapshot.py`. `formatVersion` goes to 2 and `dialect` is added. Python still reads v1.
- **`lineage-scan.ts`**:
  - `CreateScanRequest = {workspaceId, datasourceId, label 1–120, schemas? ≤ 50, consent: {hostedNotice: true, version: 1}}`.
  - `ScanSummary`.
  - `ScanStepResponse = {scan, next: 'catalog'|'parse'|null}`.
  - `GetScanResponse = {scan, downloadUrl?, expiresAt?}`.
  - `ImportScanRequest`, with the same fields as `CreateReportRequest`.
  - `ParseJobRequest = {jobId, dialect, catalogUrl, resultUploadUrl, maxModules}` and `ParseJobResponse`.
- **Billing contracts** are in §6.

**New `ApiErrorCode`s**
| Code | Status |
|---|---|
| `consent_required` | 400 |
| `plan_limit_exceeded` (body `{limit, used, plan, resetAt?}`) | 403 |
| `scan_in_progress` | 409 |
| `catalog_too_large` | 413 |
| `datasource_type_unsupported` | 422 |
| `parse_failed` | 502 |
| `parse_timeout` | 504 |

**Schemas and parity fixtures**
- JSON Schemas `lineage-diff.v1`, `lineage-unused.v1` and `lineage-catalog.v2` are generated alongside the graph schema and copied into the CLI wheel.
- Shared fixtures in `tools/lineage-cli/tests/fixtures/{diff,merge,unused}/` are consumed by **both** pytest and Vitest, so the Python and TS versions cannot drift.

## 4. CLI (`tools/lineage-cli`, data-engineer). Every command is offline unless named `share`/`login`.

**M3: `diff A B [--json] [--fail-on removed|removed-dependents|parse-regressions|any]...`**
- Exit codes: 0 = no failing change, 1 = a `--fail-on` condition matched, 2 = invalid input.
- Node ids carry no server or database name, so the same procedure on two servers diffs directly.
- `removed-dependents`: an object or column that exists in A but not in B, while B (or A's surviving modules) still reference it.

**M3: `merge -i a.json --as salesdb -i b.json --as srv2.crm … -o merged.json`**
- Local ids become `[alias].[schema].[name]`, 3- or 4-part, which the regex allows.
- An `external` stub whose id equals a rewritten id is replaced by the real node, and its edges are re-pointed. Other stubs stay `external`.
- Duplicate aliases or a missing `--as` is an error.

**M3: `unused -i lineage.json [--json] [--exclude-schema X] [--ignore-file .noesis-lineage-ignore]`**
- Results get `confidence: 'low'` whenever any module has `dynamic_sql`.
- The output always says "not referenced by database code; apps may still use it".

**M3: GitHub Action example** `tools/lineage-cli/examples/lineage-diff.yml`
- On `pull_request`, run `uvx noesis-lineage scan-files` on base (a git worktree) and on head.
- Then run `diff --fail-on removed-dependents --json` and write the job summary.
- No database and no secrets needed.

**M4: `scan-files <dir> --dialect tsql|postgres|mysql|oracle|snowflake|ansi [--catalog snapshot.json] [--default-schema dbo] -o lineage.json`**
- Walks `*.sql` in sorted order, respects `.gitignore`, and truncates files over 1 MB.
- Splits statements with the dialect splitter and `GO`.
- Discovery without a catalog:
  - `CREATE TABLE` gives a table with columns (`origin: 'ddl'`).
  - `CREATE VIEW/PROC/FUNCTION` gives a module.
  - A later `ALTER` or re-`CREATE` wins and records `redefined`.
  - Names that are referenced but never defined become `table` nodes with `origin: 'inferred'`.
  - Files with DML only become `script` nodes.
- Every node gets `source`. With `--catalog`, catalog objects load first and DDL overrides them.

**M4: `scan-dbt <project> [--manifest target/manifest.json]`**
- With a manifest:
  - Reads models, sources and seeds. Ids come from the relation's `schema`/`alias`.
  - Materialization `table|incremental|snapshot` becomes `table`; `view|ephemeral` becomes `view`.
  - `depends_on.nodes` gives `reads` edges (`source: 'dependency'`).
  - `compiled_code` is parsed for column edges when present. Documented columns come from the manifest.
- Without a manifest: models are regex-scanned for `ref()`/`source()` and marked `partial` + `jinja_unrendered`. Jinja is never executed.

**M5: dialects** (`scan --dialect mysql|oracle|snowflake`)
- Drivers are **optional extras**, imported lazily: `[mysql]` PyMySQL, `[oracle]` python-oracledb (thin mode), `[snowflake]` snowflake-connector-python.
- Each dialect gets fixed catalog queries in `catalog/<dialect>_queries.py`, bound schema parameters and a per-statement timeout.
- Read-only settings:
  - MySQL: `SET SESSION TRANSACTION READ ONLY` + `max_execution_time`.
  - Oracle: `SET TRANSACTION READ ONLY` + `call_timeout`.
  - Snowflake: `STATEMENT_TIMEOUT_IN_SECONDS`, plus a warning unless the role has only USAGE/SELECT.
- Catalog sources:
  - MySQL: `information_schema.{TABLES,COLUMNS,VIEWS,ROUTINES,KEY_COLUMN_USAGE}`. A NULL routine body gives `definition_unavailable`.
  - Oracle: `ALL_OBJECTS`, `ALL_SOURCE` (reassembled by line), `ALL_VIEWS`, `ALL_TAB_COLUMNS`, `ALL_DEPENDENCIES`, `ALL_CONSTRAINTS`, `ALL_SYNONYMS`. Package procedures are named `[schema].[pkg.proc]`. New `parse/plsql_splitter.py`.
  - Snowflake: `INFORMATION_SCHEMA.{TABLES,COLUMNS,VIEWS,FUNCTIONS,PROCEDURES}`. Only SQL / Snowflake Scripting bodies are parsed; JS, Python and Java bodies give `unsupported_language`.
- Passwords come from env (`NOESIS_MYSQL_PASSWORD`, `NOESIS_ORACLE_PASSWORD`, `NOESIS_SNOWFLAKE_PASSWORD`) or a prompt, never argv.

**M5: `pyodbc` moves to an `[mssql]` extra** (decision D6)
- If `scan --dialect tsql` runs without it, it fails with: `SQL Server scanning needs the mssql extra: uvx --from 'noesis-lineage[mssql]' noesis-lineage scan …` (exit 2).
- Update the install commands in the CLI README, the MCP README, `tools/claude-skills/noesis-lineage/SKILL.md`, the app docs and `lineage.mdx` to `uvx --from 'noesis-lineage[mssql]' noesis-lineage scan …`.

**M6: variables and parameters** (`parse/columns.py`, new `parse/flow.py`)
- Per module, keep a binding map `@var → origins`, filled from:
  - `SET @v = expr`, `SELECT @v = col FROM …` and `DECLARE @v = …`
  - PL/pgSQL `:=` and `SELECT INTO`
  - PL/SQL `INTO`
- Reads of a variable resolve to its origins, and the hop is appended to `via`.
- A parameter with no known caller is a source with `fromRole: 'parameter'`.
- `EXEC B @p = @x`, `CALL b(x)` and `PERFORM` link the caller's binding to the callee's parameter:
  - matched by name or position
  - depth cap 8
  - per-callee summaries are memoised
  - recursive cycles are not followed
- OUTPUT parameters flow back to the caller.
- Unknown bindings give `variable_unresolved`.
- `impact` and `traceColumnImpact` follow parameter hops.

**Packaging and release**
- `scan.py` exposes a pure `build_graph(catalog: CatalogData, *, dialect, options)` that does not import drivers or `httpx`.
- The AST import guard covers `build_graph`, `diff`, `merge`, `unused`, `scan-files` and `scan-dbt`.
- Release with tag `lineage-v0.2.0`, using the existing `lineage-release.yml` on GitHub `Rushilsalian/Noesis` (environments `testpypi`/`pypi`).

## 5. Apps, routes and sequences
### 5.1 M2: `apps/lineage` (frontend: pages; fullstack: routes)

**Pages**
- `/`: local file viewer, signed-out.
- `/compare`: two local files, or two stored scans.
- `/s/[slug]`, `/docs`, `/pricing`, `/sign-in`.
- `/cli/device`, `/cli/tokens`.
- `/w/[slug]/{scans,scans/[id],connections,billing}`.

`proxy.ts` (copied from `apps/atlas`) protects `/w/*` and `/cli/*`.

**Sign-in**
- Same as Atlas: `/api/auth/{request,verify,session,sign-out,sign-out-everywhere}` over `@noesis/auth`, with mail sent by `@noesis/mail`.
- The cookie is shared through `NOESIS_COOKIE_DOMAIN`.
- `getAllowedReturnOrigins` in `packages/auth` gains `NEXT_PUBLIC_LINEAGE_APP_URL` (security review).
- **First run (D9):** a signed-in user with no workspace can create a free one via `noesis_create_workspace`.

**Share API move**
- `apps/web/lib/server/lineage/**` moves to **`packages/lineage-server`** (server-only).
- Both apps mount `/api/v1/lineage/reports*` and `/api/v1/cli/*`. CLI ≤ 0.1.1 hard-codes `app.usenoesis.dev`, and httpx does not follow redirects on POST.
- The `apps/web` mounts stay for **6 months, then return 410** with an upgrade message (D8).
- `/api/cron/lineage-cleanup` moves to `apps/lineage`.

**Redirects** (308, in `apps/web/next.config.ts`)
- `/lineage` → `${LINEAGE}/`
- `/lineage/s/:slug` → `/s/:slug`
- `/docs/lineage` → `/docs`
- `/cli/:path*` → `/cli/:path*`

The device-start response returns the lineage host as `verificationUri`.

**CLI changes**
- `DEFAULT_API_URL = "https://lineage.usenoesis.dev"`.
- The token-issuer check treats exactly `{app,lineage}.usenoesis.dev` as one issuer.

**Link updates**
- `apps/main-site/content/products/lineage.mdx`
- the CLI and MCP READMEs, the skill
- `scripts/verify-url-inventory.mjs`

### 5.2 M3: Compare and Unused in the app
- TS ports live in `packages/lineage-viewer/src/analysis/{diff,merge,unused}.ts`. They are pure modules with no React.
- They run in the browser, so **local files** are compared with no upload (free, signed-out).
- The Compare view shows lists of added, removed and changed items, plus a union graph coloured by status.
- The Unused panel is a viewer tab with category filters and CSV export.
- Compare of **stored scans** goes through the plan checks in §6.

### 5.3 M8: hosted scan (D1 approved). Node reads the catalog; one Python function parses
**Spike first (go/no-go):** a `apps/lineage/api/lineage_parse.py` hello-world deployed next to Next.js in `noesis-lineage` (routing, Python 3.12, cold start, 60 s duration). If it fails, M8 ships the "guided local scan" fallback: the app builds the `uvx …` command and the user imports the result.

1. **Browser → `POST /api/v1/lineage/scans`**
   - Checks, in order: session → `requireRole(workspace, 'editor')` → Origin → Zod (consent required) → **`assertLineageLimit(…, 'hostedScan')`** (§6) → datasource `active` and type ∈ {postgres, mysql, mssql, snowflake}.
   - Insert `queued` via `withUserRls`. A partial unique index allows one active scan per workspace.
   - Audit `lineage.scan.create` with `consent_version`.
2. **Browser → `POST /scans/:id/catalog`** (`maxDuration` 60)
   - Status `reading`. `getConnector` decrypts inside the connector.
   - `packages/query-engine/src/catalog/<dialect>.ts` runs fixed queries mirroring Python's, with bound filters, a 15 s timeout per statement and a 35 s total budget counted from the start of the catalog request (the route's `maxDuration` is 60 s). A scan stuck in `reading` for more than 90 s (last write) may be taken over by the next catalog call.
   - Caps: the plan's `maxObjectsPerScan`, the hard cap of 5,000 modules and a 20 MiB snapshot. Over a cap → `catalog_too_large` with "use the CLI".
   - Connectors' 5,000-row cap is replaced by a catalog-specific cap on this path only.
   - The snapshot is Zod-validated and uploaded with the service client to `noesis-lineage/catalogs/<ws>/<id>.json`. Status `parsing`.
3. **Browser → `POST /scans/:id/parse`** (`maxDuration` 60)
   - Node creates a signed download URL for the catalog (120 s) and a signed upload URL for `scans/<ws>/<id>.json`.
   - Node POSTs `ParseJobRequest` to `/api/lineage_parse` with `x-noesis-signature = HMAC-SHA256(NOESIS_LINEAGE_PARSE_SECRET, ts.body)`, 60 s skew and a 55 s timeout.
   - Python verifies the HMAC, fetches only from the Supabase host allow-list, runs `build_graph` + `validate_graph` (no `--include-sql`), PUTs the result and returns sha/size/summary.
   - Node downloads the result and runs `LineageGraph.safeParse` on it, checks the sha, deletes the catalog and sets status `ready`. `expires_at` = now + the plan's `retentionDays`.
4. **Browser → `GET /scans/:id`** returns a signed URL (300 s), and the viewer fetches from Storage.

**Other routes and rules**
- `POST /scans/import` + `/:id/complete` lets users upload a CLI `lineage.json` as a stored scan (counts as a stored scan, not a hosted scan). `PATCH/DELETE /scans/:id` also exist.
- Datasource CRUD/test routes in `apps/lineage` mount logic moved from `apps/web/lib/server/datasources/**` into `@noesis/query-engine/datasources`. Embed behaviour does not change, and Embed tests must pass unmodified.
- Write-capable logins follow the existing `write_access_accepted` flow.
- **Notice** (versioned modal before a user's first hosted scan, stored as `consent_version`):
  - object names, columns and module definitions go to Noesis servers (Sydney)
  - the catalog is deleted as soon as the scan finishes, and within two days if a scan is abandoned (Vercel Hobby crons run once a day, at any time within the scheduled hour; security review M4)
  - stored graphs have no full SQL but do contain rules (filter, join and aggregation text up to 2,000 characters)
  - the free CLI is the private option

## 6. M7: Plans and limits (rule 7: sold only through `noesis_payment_requests`)
**Free regardless of plan** (no workspace needed):
- local file viewer
- Compare and Unused of local files (in the browser)
- public/unlisted shared reports created with the CLI's `share` (existing caps: 50 per user, 10 per hour)
- `/docs` and `/pricing`
- the CLI, MCP and extension

**Plan-gated, per workspace:**
- hosted scans
- saved datasources
- stored scans, scan history, and Compare of stored scans
- private workspace reports
- team members using the gated features

| Limit (`LineagePlanLimits`) | Free | Pro | Team |
|---|---|---|---|
| `hostedScansPerMonth` (UTC calendar month) | 3 | 50 | 200 |
| `datasources` (non-demo datasources in the workspace) | 1 | 5 | 20 |
| `storedScans` (hosted + imported) | 5 | 100 | 500 |
| `retentionDays` (stored scans) | 14 | 180 | 365 |
| `privateReports` (workspace-scoped, members can view) | 0 | 25 | 200 |
| `maxObjectsPerScan` (hosted) | 2,000 | 20,000 | 20,000 |
| `members` (allowed to use gated features) | 1 | 3 | 15 |
| `storedCompare` | no | yes | yes |
| **Monthly INR (set 2026-12-18, founder decision)** | ₹0 | ₹999 | ₹3,999 |

Every plan keeps one active scan per workspace. The hard caps (5,000 modules, 20 MiB) send big databases to the CLI.

**Contracts** (`packages/shared/src/billing.ts`, additive)
- New `SellablePlan` base type `{slug, productSlug, name, monthlyInr, tagline, features}`. The existing `PlanDefinition` extends it, unchanged.
- `ProductPlanConfigEntry.plans` widens to `readonly SellablePlan[]`.
- New `LineagePlanSlug = z.enum(['lineage_free','lineage_pro','lineage_team'])`. Plan names must stay unique across the catalog because payment rows store only `plan`.
- New `LineagePlanLimits` (strict Zod) and `LINEAGE_PLAN_DEFINITIONS`.
- `PRODUCT_PLAN_CATALOG.lineage = {productSlug: 'lineage', productName: 'Lineage by Noesis', plans: [free, pro, team]}`. Free is shown but cannot be bought (amount must be > 0).
- `PlanSlug` and `PlanLimitsSchema` are untouched: `noesis_workspaces.plan` remains the Embed plan.
- `planDefinitionForName` and the payment DTO resolve lineage plan names.
- New `LineageBillingSummary = {plan, status, currentPeriodEnd, limits, usage: {hostedScansThisMonth, datasources, storedScans, privateReports, members}}`.
- Update `PLAN_DEFINITIONS.free.features` so it no longer calls the app "free"; the CLI is.

**Enforcement: one function, server-side only**
- `packages/lineage-server/src/entitlements.ts` exports:
  - `getLineageEntitlement(tx, workspaceId)`
  - `assertLineageLimit(tx, workspaceId, kind, increment = 1)`
- Both are called inside the route handler's `withUserRls` transaction:
  - Take `pg_advisory_xact_lock(hashtext('noesis_lineage:' || workspace_id))`.
  - Read `noesis_subscriptions` where `product_slug = 'lineage' and status in ('active','grace')`. Members can read it under RLS. If there is no row, the plan is `lineage_free`.
  - Count usage from `noesis_lineage_scans`, `noesis_datasources`, `noesis_lineage_reports` and `noesis_workspace_members`.
  - Throw `plan_limit_exceeded` when a limit would be exceeded.
- The browser only displays the summary and never decides.
- Every gated route calls the function:
  - scan create
  - import
  - datasource create (lineage app only; Embed datasource routes stay unaffected)
  - report visibility `private` + workspace
  - stored-scan compare
- **Downgrade or expiry** never deletes data. New creates are blocked while usage is over the limit, and existing stored scans keep their `expires_at`.

**Billing flow (reuse)**
- `apps/web/lib/server/billing/{upi-payments,plans-config}.ts` and the payment-request route logic move to **`packages/billing`** (server-only). Both apps mount the existing `/api/v1/billing/*` payment-request routes.
- The flow is unchanged: request (amount computed server-side from the catalog) → UPI QR → UTR + proof upload (`noesis-payment-proofs`) → admin email → approve or reject at `app.usenoesis.dev/admin/payments` (stays in `apps/web`).
- Approval creates or extends `noesis_subscriptions` for `(workspace_id, 'lineage')`.
- `apps/lineage` gets:
  - `/pricing`: public, reads `PRODUCT_PLAN_CATALOG.lineage`.
  - `/w/[slug]/billing` (owner/admin): current plan, usage meters, upgrade and renew through the payment-request dialog, payment history.
- **Housekeeping guard:** the billing cron's `noesis_workspaces.plan` sync and the approval function's workspace-plan update must apply only to Embed, Atlas and Suite plans. Verify both, and add a guard plus a test so lineage subscriptions never change `noesis_workspaces.plan`. Lineage renewal reminders and the active → grace → expired transition reuse the generic per-product path.
- **DB:** no billing schema change (`product_slug`/`plan` are free text with format checks). §7 adds the workspace-report policy.

## 7. Database changes (db-engineer). Migration `<ts>_noesis_lineage_scans.sql` (M8)
**Table `noesis_lineage_scans`**
- Keys:
  - `id uuid pk`
  - `workspace_id uuid not null → noesis_workspaces on delete cascade`
  - `created_by uuid → noesis_users on delete set null`
  - `datasource_id uuid null`, with composite FK `(datasource_id, workspace_id) → noesis_datasources(id, workspace_id) on delete set null (datasource_id)` (needs PG ≥ 15; check dev first)
- Columns and checks:
  - `origin text check in ('hosted','upload')`
  - `label text 1–120`
  - `dialect text`
  - `status text check in ('queued','reading','parsing','ready','failed')`
  - `error_code text`
  - `storage_path text check = 'scans/'||workspace_id||'/'||id||'.json'`
  - `catalog_path text null check = 'catalogs/'||workspace_id||'/'||id||'.json'`
  - `size_bytes bigint 1–20971520`
  - `sha256 text ~ '^[0-9a-f]{64}$'`
  - `schema_version smallint default 1`
  - `object_count int`
  - `parse_summary jsonb`
  - `consent_version smallint`
  - `created_at`, `finished_at`
  - `updated_at`, with trigger `noesis_lineage_scans_updated_at`
  - `expires_at timestamptz not null` (set from the plan by the route)
  - table check: `origin <> 'hosted' or consent_version is not null`

**Indexes**
- `noesis_lineage_scans_workspace_idx (workspace_id, created_at desc)`
- `noesis_lineage_scans_datasource_idx`
- `noesis_lineage_scans_month_idx (workspace_id, created_at) where origin = 'hosted'` (monthly count)
- partial unique `noesis_lineage_scans_one_active_idx (workspace_id) where status in ('queued','reading','parsing')`
- `noesis_lineage_scans_expires_idx`

**RLS** (enabled). Policies `to noesis_app`:
- `noesis_lineage_scans_member_select` (`noesis_is_member(workspace_id,'viewer')`)
- `noesis_lineage_scans_editor_{insert,update,delete}` (`'editor'`; insert also requires `created_by` = `noesis.user_id`)

Column-level insert/update grants cover only the columns the routes write. Revoke all from `anon` and `authenticated`.

**`noesis_lineage_reports`**
- New policy `noesis_lineage_reports_workspace_member_select`: `workspace_id is not null and noesis_is_member(workspace_id,'viewer')`, so private workspace reports are visible to members.
- Index `noesis_lineage_reports_workspace_idx (workspace_id, created_at desc)`.
- Writes stay in route handlers. Existing user-owned private reports are grandfathered.

**Function** `noesis_lineage_fail_stale_scans(p_minutes int default 15) returns int`: `search_path = ''`, `service_role` only.

**Unchanged:** bucket `noesis-lineage` (prefixes `scans/`, `catalogs/`), `noesis_datasources`, and the billing tables. Then run `pnpm db:types`. security-reviewer is mandatory.

## 8. Vercel concerns
**Project (D3).** Claude creates the `noesis-lineage` project with the Vercel CLI:
- root `apps/lineage`, region `syd1`
- domain `lineage.usenoesis.dev`
- env vars below

The founder adds a DNS record only if the domain's DNS is not managed in Vercel.

**Runtimes and config**
- All Next.js handlers use Node.js (`force-dynamic`, `no-store`).
- The Python 3.12 function is `api/lineage_parse.py`. `requirements.txt` pins `noesis-lineage==0.2.0` from PyPI (D2), so it needs no extras and no drivers.
- `vercel.json`:
  - `functions`: the parse function, `maxDuration` 60
  - crons: `lineage-cleanup` 03:00 and `lineage-scans` 03:15 (fail stale scans, delete catalogs older than 1 h, delete expired scans)
  - the billing housekeeping cron stays in `apps/web` and is product-generic

**Budgets**
- Handlers < 500 ms, except catalog/parse.
- AdventureWorks hosted scan end to end < 15 s; 5,000-module synthetic snapshot parse < 45 s (measured on preview).
- Bodies never carry graphs or catalogs (signed URLs only).

**Previews.** The Node → Python call targets `https://${VERCEL_URL}` and sends `x-vercel-protection-bypass`.

**Env (Preview + Production, sensitive)**
- Supabase server vars
- `NOESIS_AUTH_PEPPER`, `NOESIS_COOKIE_DOMAIN`
- SMTP vars
- `NOESIS_ENCRYPTION_KEY` (+ `_PREVIOUS`), with **the same values as `noesis-web`**
- `CRON_SECRET`, `IP_HASH_SECRET`
- `NOESIS_UPI_VPA`, `NOESIS_UPI_PAYEE_NAME`, `NOESIS_ADMIN_EMAIL`, `NOESIS_ACTION_SIGNING_KEY`
- `NOESIS_LINEAGE_PARSE_SECRET` (new)
- `NEXT_PUBLIC_LINEAGE_APP_URL` (new; also added to the other two apps)

**CSP:** `connect-src 'self' <supabase-host>`, `worker-src 'self' blob:`.

## 9. Edge cases, failure modes, security
- **Isolation:**
  - Scans and subscriptions are always loaded by `(id, workspace_id)` under `withUserRls`.
  - Datasources are loaded with the service client by `(id, workspace_id)`, only after the role check and the RLS-scoped scan load have passed in the same request. `noesis_datasources` has no `noesis_app` grant (same as the console), so it cannot be read under `withUserRls`.
  - Non-members get 404, never 403.
  - Otherwise the service client is used only for Storage, cron and the existing admin billing actions.
- **Billing:**
  - The amount is computed server-side from the catalog only. A client-sent plan or price is ignored.
  - Limits are checked under an advisory lock, so concurrent creates cannot both pass.
  - The `grace` status keeps paid limits.
  - The test ₹1 plan reuses `test_1inr`.
- **Secrets:**
  - Credentials are decrypted only inside connectors.
  - The Python function gets URLs only; the HMAC secret lives in env.
  - Logs carry ids, counts, codes and hashes, never object names, SQL, rules, aliases or UTRs.
- **Rule 9:** catalog SELECTs only, inside non-persisting transactions, with timeouts and caps. Snowflake cannot set a session read-only, so the hosted path relies on the existing role check and the CLI warns.
- **Failures:**
  - A tab closed mid-scan leaves a stale row, which is failed lazily or by cron; the catalog is deleted.
  - Python timeout → `parse_timeout`.
  - sha mismatch or invalid graph → object deleted, `parse_failed`.
  - Datasource deleted mid-scan → the scan fails.
  - A downgrade mid-scan does not stop that scan.
- **Analysis:**
  - Duplicate merge aliases → error. Cycles are allowed.
  - Diffing graphs of different dialects is allowed, with a warning.
  - `unused` never says "safe to drop".
- **Python function:** fetch-host allow-list, 25 MiB cap, no redirects, stdlib HTTP only.
- **Rule 10:** CLI, MCP and extension send nothing. The extension is tested for zero network modules.

## 10. M9 large graphs, M10 MCP, M11 extension
**M9 large graphs**
- Parsing and Zod validation run in a worker.
- **Overview mode** (> 2,000 nodes) uses WebGL (sigma.js + graphology):
  - schema/database super-nodes laid out by ELK (≤ 500 clusters)
  - in-cluster positions from ForceAtlas2 in a worker
  - labels shown only above a zoom threshold
  - a schema over 1,500 objects is split into connected parts of ≤ 1,000, so every object can be opened in detail
  - zoomed in, only the edges of objects on screen are drawn (≤ 20,000)
- **Detail mode** keeps React Flow + ELK for one cluster or an N-hop neighbourhood of ≤ 1,500 nodes.
- Layouts are cached in IndexedDB by graph sha + cluster.
- **Budget** (bench at 20,000 nodes / 60,000 edges / 40 schemas, production build, 4× CPU throttle, median of 5):
  - open → interactive overview < 4 s
  - pan/zoom ≥ 45 fps
  - 500-node neighbourhood < 1.2 s
  - heap < 600 MB
  - the 2,000-node budget from `lineage.md` (< 3 s) still holds
  - standalone `viewer.html` < 3 MB

**M10 MCP (D4)**
- New workflow `.github/workflows/lineage-mcp-release.yml` on GitHub `Rushilsalian/Noesis`, using the same pattern as `lineage-release.yml`:
  - tag `lineage-mcp-v*`, checked against `__version__`
  - TestPyPI (environment `testpypi`), then PyPI (environment `pypi`)
  - OIDC trusted publishing for final releases only
- Release order: CLI `lineage-v0.2.0` first, then MCP `0.2.0`.
- The dependency becomes `noesis-lineage>=0.2.0,<0.3`; `[tool.uv.sources]` stays for local development.
- The README switches to `uvx noesis-lineage-mcp`.
- New tools, all under the existing path sandbox and 50 MiB cap, never overwriting a non-lineage file, with strings clipped to 500 characters:
  - `lineage_diff(path_a, path_b, fail_on?)`
  - `lineage_merge(inputs[{path, alias}], output)`
  - `lineage_unused(path, categories?, limit ≤ 500)`
  - `lineage_scan_files(dir, dialect, output)`
- Claude writes a setup guide for the founder: register pending trusted publishers on TestPyPI and PyPI with owner `Rushilsalian`, repo `Noesis`, workflow `lineage-mcp-release.yml`, environments `testpypi`/`pypi`.

**M11 extension (D5)** `tools/vscode-lineage`
- TypeScript, esbuild bundle. It reuses `packages/lineage-viewer/src/{impact,analysis}` as pure modules.
- Finds `lineage.json` through setting `noesisLineage.graphPath` or a workspace search.
- Maps the open file to nodes by `source.file`, falling back to the `CREATE|ALTER … <name>` header.
- Shows:
  - a CodeLens ("N readers · M writers · impacts K")
  - a hover
  - an Impact tree view (up/downstream, column picker)
  - a webview with the bundled standalone viewer (CSP `connect-src 'none'`)
- Optional rescan on save runs the local `noesis-lineage scan-files` via `child_process` (off by default).
- No network, no telemetry.
- Release: `vscode-lineage-release.yml` (tag `vscode-lineage-v*`, `VSCE_PAT` in a GitHub environment that requires approval).
- Claude writes the founder a guide for creating the Marketplace publisher and the PAT. Open VSX is optional.

## 11. Test plan and gate (qa-engineer)
**pytest**
- **M3 analysis:** diff (exit codes, each `--fail-on`), merge (stub resolution, alias conflicts), unused (categories, low confidence).
- **M4 scans:**
  - scan-files: redefinitions, inferred objects, scripts, `source` lines.
  - dbt: manifest fixture from the jaffle-shop sample (Apache-2.0, attribution in the README), plus the no-manifest partial case.
- **M5 dialects:**
  - MySQL, Oracle and Snowflake via **catalog-snapshot fixtures and golden files only** (≥ 15 modules each, `ok` ≥ 80%). There are no dev instances (D10), so their live tests are marked `live_mysql`/`live_oracle`/`live_snowflake` and skipped. The gate records them as "not run (no instance)".
  - Missing `pyodbc` gives the install-the-extra message.
  - `build_graph` runs with drivers blocked.
- **M6 flow:** SET/SELECT assignment, EXEC named/positional, OUTPUT, recursion cap, PL/pgSQL `:=`.
- **Guards and lint:** the import guard covers every offline path; `ruff`; `mypy --strict`.
- **Live (manual):** local SQL Server and Postgres only.

**Vitest**
- New contracts and JSON Schema drift.
- TS ↔ Python parity on the shared fixtures.
- Scan routes: auth order, 404-not-403, one active scan, consent, caps, sha mismatch, stale handling.
- HMAC sign/verify and skew.
- Node catalog readers against recorded rows for each dialect.
- Redirects; the CLI issuer alias; the 410 after the window (clock-injected).
- **Billing:**
  - `assertLineageLimit` for every limit and plan, at the boundary and one over.
  - Monthly reset at the UTC month start.
  - `grace` keeps limits; `expired` falls back to free.
  - Concurrent creates under the lock.
  - Server-computed amount for `lineage_pro`/`lineage_team`; client price ignored.
  - The free plan cannot be bought.
  - Approval creates `(workspace, 'lineage')` and leaves `noesis_workspaces.plan` unchanged.
  - Embed billing tests pass unmodified.

**RLS** (`tests/rls/lineage-*`, dev project)
- On scans: a viewer can select but not write; an editor can write; a non-member sees 0 rows; unset `noesis.user_id` sees 0 rows; `anon`/`authenticated` have no grants.
- The composite FK rejects a cross-workspace datasource.
- A second active scan is blocked.
- Workspace reports are visible to members only.
- Members can read their workspace's lineage subscription and cannot write it.

**e2e (Playwright, `apps/lineage/e2e`)**
- Signed-out local open, and Compare of two files with zero network requests.
- Sign-in on lineage, then the session is valid on `app.` (preview with the custom domain).
- Old-URL redirects.
- CLI share, then `/s/<slug>`.
- Free workspace: hosted scan of the demo Postgres datasource, then the 4th hosted scan in a month is blocked with an upgrade CTA.
- ₹1 test payment: approved through admin, then the plan becomes Pro and the limits lift.
- The Unused panel.

**Performance:** the M9 bench, the hosted parse timing and the Python cold start (numbers go in the handoff).

**Python function:** bad HMAC → 401, foreign host refused, oversize refused.

**Gate:**
- all of the above green, with the dialect live tests listed as skipped
- `/gate`
- security-reviewer PASS on:
  - the migration and RLS
  - the `packages/auth` origin change
  - datasource reuse and the Python function
  - billing enforcement and `packages/billing`
  - the CLI issuer alias
  - the extension's no-network guarantee

## 12. Rule check, decisions and open items
**Decisions (founder, 2026-12-10)**
- **D0 Pricing.** The `apps/lineage` app is paid, with a free tier. The CLI, MCP and extension stay free under Apache-2.0. Sold only via `PRODUCT_PLAN_CATALOG.lineage` + `noesis_payment_requests` (§6).
  - M1 updates CLAUDE.md: the product list ("Embed … the only product with paid plans" becomes Embed and the Lineage app), and rule 7 ("only plans in `PRODUCT_PLAN_CATALOG` (Embed and Lineage)").
  - The site's `lineage.mdx` stops calling the app free and keeps "CLI free, Apache-2.0".
- **D1 Rule-2 exception approved:** one stateless, HMAC-authenticated Python Vercel function that only parses, with no database access and no credentials. The spike runs first as a go/no-go. M1 updates CLAUDE.md rule 2 and TA §2.
- **D2:** the Python function pins the PyPI `noesis-lineage` release.
- **D3:** Claude creates the Vercel project, domain and env vars with the connected CLIs.
- **D4/D5:** the founder sets up the PyPI pending trusted publisher and the VS Code Marketplace publisher using guides from Claude. MCP releases use `lineage-mcp-release.yml`, tag `lineage-mcp-v*`, environments `testpypi`/`pypi`, repo `Rushilsalian/Noesis`.
- **D6:** `pyodbc` moves to the `[mssql]` extra; docs and the error message are updated.
- **D7:** quotas are replaced by §6 plans.
- **D8:** 6-month deprecation for the `app.` API mounts, then 410.
- **D9:** Lineage-only users can create a free workspace.
- **D10:** this is Phase 7. MySQL, Oracle and Snowflake are covered by fixtures only, with live tests skipped.

**Still open**
- **O1:** final Pro/Team INR prices and limit numbers. They must be confirmed before M8 ships; M7 can merge with the proposed values behind the catalog.
- **O2:** a DNS record for `lineage.usenoesis.dev`, only if the domain's DNS is not managed in Vercel.

**CLAUDE.md edits** (rule 2 and rule 7 wording) are made in M1 by the main session with the founder's direct confirmation, since an agent message is not approval.

**Rule check**
- Rule 2: covered by D1.
- Rules 3/4: prefixed migration, RLS on.
- Rules 5/6: no browser Supabase client; `withUserRls` for scans and limits; service client only for Storage, cron and admin billing.
- Rule 7: covered by D0.
- Rule 9: see §9.
- Rule 10: the CLI is unchanged; hosted scanning is opt-in and lives in the web app.
- Rule 12: secrets are env-only.

**New dependencies (PR notes)**
- **Python extras** PyMySQL (MIT), python-oracledb (Apache-2.0/UPL) and snowflake-connector-python (Apache-2.0); `pyodbc` moves to an extra. These need no system ODBC.
- **JS** `sigma`, `graphology` and `graphology-layout-forceatlas2` (MIT), for 20k-node WebGL rendering.
- **Extension (dev only)** `@types/vscode`, `@vscode/vsce`, `esbuild`.
- **Python function:** stdlib only.

## 13. File ownership
| Agent | Owns |
|---|---|
| fullstack | `packages/shared/src/{lineage*,billing}.ts` + tests, `packages/shared/schema/**`, `gen:lineage-schema` (sole writer of the CLI `schema/*.json`); `packages/lineage-server/**` (incl. `entitlements.ts`); `packages/billing/**` + thin mounts in `apps/web/app/api/v1/billing/**`, `apps/web/lib/server/billing/**` (removal after the move, housekeeping guard); `packages/query-engine/src/{catalog,datasources}/**`; `apps/lineage/app/api/**`, `apps/lineage/{proxy.ts,vercel.json,next.config.ts,lib/server/**}`; `apps/web/app/api/v1/{lineage,cli}/**` (thin mounts), `apps/web/next.config.ts` redirects, removal of `apps/web/lib/server/lineage/**` and `apps/web/app/{lineage,docs/lineage,cli}`; `packages/auth/src/config.ts`; `scripts/verify-url-inventory.mjs`, `.env.example` files, `package.json`/`pnpm-lock.yaml`; Vercel project/env setup (D3) |
| frontend | `apps/lineage/app/**` except `api/` (incl. `/pricing`, `/w/[slug]/billing`), `apps/lineage/components/**`; `packages/lineage-viewer/**` except `bench/` (incl. `src/analysis/**`, overview mode); `scripts/sync-lineage-viewer.mjs` (sole writer of the CLI `viewer/viewer.html` + `.sha256`); `apps/main-site/content/products/lineage.mdx` (app = paid with a free tier; CLI/MCP/extension free under Apache-2.0; `[mssql]` install command); `tools/vscode-lineage/**`, `.github/workflows/vscode-lineage-release.yml` |
| data-engineer | `tools/lineage-cli/**` except synced artefacts and `tests/test_parse_*.py`; `tools/lineage-mcp/**`; `tools/claude-skills/noesis-lineage/**`; `apps/lineage/api/lineage_parse.py` + `requirements.txt`; `.github/workflows/lineage-mcp-release.yml` |
| db-engineer | `supabase/migrations/<ts>_noesis_lineage_scans.sql`, `packages/db/src/types.ts` |
| qa-engineer | `tests/rls/lineage-*`, `apps/lineage/e2e/**`, `packages/lineage-viewer/bench/**`, `tools/lineage-cli/tests/test_parse_*.py`, `tools/lineage-cli/tests/fixtures/{diff,merge,unused}/**`, `.github/workflows/ci.yml` (adds `apps/lineage`, Python function and extension jobs) |
| architect / main session | this spec; `TechnicalArchitecture.md` §2/3/4/8 and `CLAUDE.md` (rules 2 and 7, product list) in M1 with founder confirmation; PyPI and Marketplace setup guides (D4/D5) |
