# Phase 2 (embed-core) — new dependencies

All versions are pinned exactly and were published at least 2 weeks before 2026-12-02. Added by task 2.2 (per `docs/specs/embed-core.md` §11).

| Package | Where | Why |
|---|---|---|
| `kysely@0.29.9` | `@noesis/query-engine` | Compile-only SQL builder (`DummyDriver`) for postgres/mysql/mssql dialects; keeps all values as bound parameters. |
| `pg@8.23.1` | `@noesis/query-engine` | Postgres and demo-datasource connector (read-only txn, statement timeout). |
| `mysql2@3.24.6` | `@noesis/query-engine` | MySQL connector. |
| `mssql@12.7.14` | `@noesis/query-engine` | SQL Server connector (pulls in `tedious`). |
| `ipaddr.js@2.5.0` | `@noesis/query-engine` | IPv4/IPv6 range classification for the SSRF guard (private, loopback, link-local, CGNAT, mapped forms). |
| `@noesis/shared` (workspace) | `@noesis/query-engine` | Shared Zod contracts and inferred types. |
| `@types/pg@8.23.1` (dev) | `@noesis/query-engine` | Types for `pg` (no bundled types). |
| `@types/mssql@12.3.0` (dev) | `@noesis/query-engine` | Types for `mssql` (no bundled types). |
| `echarts@6.1.0` | `@noesis/charts` | Apache ECharts (modular imports) for all dashboard charts. |
| `react-grid-layout@2.3.0` | `web` | 12-column drag/resize dashboard builder grid (ships its own types). |

Config: `apps/web/next.config.ts` adds `serverExternalPackages: ['pg', 'mysql2', 'mssql', 'tedious']` so the drivers are not bundled.

`mysql2` and `kysely` ship their own types. No Docker or other tooling added.
- `@noesis/charts`: `@noesis/shared` (workspace) for `ChartSpec`/`QueryResult`/`NumberFormat` types; `react` as a `^19` peer + 19.2.9 / `@types/react` 19.2.18 dev — the package now ships React components and pnpm's strict layout requires declaring them.

## Security-review follow-up (2.4): no new dependencies

Row caps are enforced while streaming without adding `pg-cursor` / `pg-query-stream`:
- **pg / demo:** a server-side cursor in the read-only transaction (`DECLARE ... NO SCROLL CURSOR FOR <compiled sql>` with bound parameters, then `FETCH FORWARD n` in batches of 200), stopping at `maxRows + 1` rows or the 16 MB byte budget.
- **mysql2:** `query().stream()` (already in `mysql2`), destroyed at the cap; the session `sql_mode` has `NO_BACKSLASH_ESCAPES` cleared first because streaming uses client-side interpolation.
- **mssql:** `request.stream = true` with `cancel()` at the cap.

pg 8.23 negotiates SCRAM-SHA-256-PLUS (channel binding) automatically when the server offers it; it has no option to require it.
