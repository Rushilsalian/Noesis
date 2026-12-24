# Spec: Lineage next (triggers, PR comment, data dictionary, drift alerts, jobs and reports)

> Status: M1 built, not released (live SQL Server scan outstanding, §3) · M2–M5 awaiting founder approval · Branch: one per milestone
> Builds on `lineage.md`, `lineage-platform.md`, `column-lineage-impact.md`, `postgres-lineage.md`. Founder decisions of 2026-12-24 and open questions are in §9.

## 1. Goal and non-goals

**Goal:** close the gaps that make "who writes this table?" and "is this unused?" wrong, then put the answers where teams already work (pull requests, docs, alerts).

**Defects confirmed today** (snapshot scans on `main`, 2026-12-24):
- **SQL Server:** `OBJECTS` filters out type `TR`. A table written only by a trigger is reported as `table_unread`, and the trigger is dropped with no parse issue or warning.
- **PostgreSQL:** the trigger function is parsed, but its binding to a table is not read. A live function is reported as `function_uncalled` and its table as `table_unread`.

| # | Milestone | Ships in | Migration | Security review |
|---|---|---|---|---|
| M1 | Trigger lineage (SQL Server, PostgreSQL) | CLI, viewer, hosted scans | no | yes (catalog queries) |
| M2 | Pull request comment | CLI + example workflow | no | no |
| M3 | Data dictionary (`docs`) | CLI | no | yes (catalog queries) |
| M4 | Scheduled scans and drift alerts | Lineage app (paid) | yes | yes |
| M5 | SQL Agent jobs, SSRS reports | CLI | no | yes (msdb, XML input) |

**Releases:** A = M1 + M2 + M3 (one CLI minor), B = M4, C = M5. M4 depends on M1, because alerts on a graph without triggers would be misleading.

**Non-goals:** DDL, logon and server triggers; MySQL and Oracle triggers (M1 warns instead of staying silent); a published GitHub Action or GitHub App; hosted scans of jobs; SSIS packages (revisit when a customer asks); graph schema v2.

## 2. Contracts (`packages/shared`, mirrored in `validate.py`)

`schemaVersion` stays 1 and every change is additive, as in `lineage-platform.md` §3. Older CLIs and viewers reject graphs that use the new values; the README says so.

**Graph**
- `LineageNodeType` + `trigger` (M1), `job`, `report` (M5). `trigger` joins `MODULE_TYPES`, so `parseStatus` is required.
- `LineageEdgeKind` + `fires`, always table or view → trigger.
- `LineageNode.trigger?: {timing: 'before'|'after'|'instead_of', events: ('insert'|'update'|'delete'|'truncate')[], enabled: boolean}`.
- `LineageNode.description?` and `LineageColumn.description?`, ≤ 2,000 characters (M3).
- `LineageNode.definitionHash?`, sha256 of the normalised definition (M4).
- `LineageMeta.objectCounts.triggers?`.

**Catalog snapshot `formatVersion: 3`:** v2 plus `triggers[]` (`schema, name, parentSchema, parentName, timing, events, enabled, definition?, language?, functionSchema?, functionName?, oldTable?, newTable?`), written only when there are triggers. M3 adds `descriptions[]`. Python and Zod keep reading v1 and v2.

**Edge semantics that both diff ports, both `unused` ports and `impact` must share**
- In `diff`, the dependant of a `fires` edge is its `to` end, as for `reads`. Every other kind keeps the current rule.
- In `unused`, neither `fires` nor a trigger reading its own table counts as a use, and triggers are never reported as uncalled. A table with an enabled trigger is still reported when nothing else uses it, but with `confidence: low` and the trigger count in the reason.
- In `impact`, object traversal already follows edge direction, so `orders → trigger → audit_log` works without a special case.

## 3. M1: Trigger lineage

**SQL Server**
- Read `sys.triggers` (`parent_class = 1`, `is_ms_shipped = 0`) joined to `sys.trigger_events` and `sys.sql_modules`. Mirror the queries in `packages/query-engine/src/catalog/mssql.ts`.
- Node id `[schema].[trigger]`, using the parent object's schema.
- In a trigger body, `inserted` and `deleted` resolve to the parent object for table, column and rule lineage. This is scoped to triggers: the same names in an `OUTPUT` clause keep today's behaviour.

**PostgreSQL**
- Read `pg_trigger` where `not tgisinternal`; decode timing and events from `tgtype`, state from `tgenabled`. Triggers cloned onto partitions collapse onto the parent table.
- Trigger names are unique per table only, so the id is `[schema].[table.trigger]` (same pattern as Oracle `[pkg.proc]`).
- Edges: `fires: table → trigger` and `calls: trigger → function`. The function keeps its own `writes` and `reads` edges.
- `NEW.col` and `OLD.col` resolve once per bound table. Column edges run from the bound table to the target, with `via: ['<function id>:NEW']`. Above 50 bound tables, keep object edges only and record `truncated`.

**All inputs**
- `scan-files` parses `CREATE/ALTER TRIGGER` for both dialects and drops the "Triggers are not analysed" issue there. Other dialects keep it.
- Disabled triggers stay in the graph with `enabled: false`; the viewer draws them dashed.
- A live MySQL or Oracle scan prints one warning that triggers are not included. Snowflake has no triggers.
- The hosted-scan notice names triggers, and `SCAN_CONSENT_VERSION` goes to 2, because their SQL is now sent too.
- `INSTEAD OF` triggers keep the writer's edge to the view and add the trigger's real target.
- Triggers count toward the 5,000-module hosted cap.
- If the trigger query itself fails, the scan continues without triggers (CLI warning, server log event).

**Viewer:** trigger node style and filter, `fires` edge style, timing/events/state in the detail panel, triggers listed under "Written by" with their table.

**Copy to update on release:** the two guides that say triggers are not covered, the trigger guide, the product page and the CLI, MCP and skill docs.

**Acceptance**
- Both defects in §1 are gone, shown by fixtures that fail on today's code.
- One function bound to two tables gives correct column edges for each, with no cross-table edges.
- Cascading and self-writing triggers terminate in `impact`.
- Live scans: PostgreSQL 16 done on 2026-12-24 (CLI and hosted readers return the same triggers). SQL Server is still to do before the CLI release; the founder approved deploying the hosted reader first, with the fail-safe above.

## 4. M2: Pull request comment

- **CLI:** `diff A B --format text|json|markdown` (`--json` stays as an alias). No network code is added.
- **Markdown content, in order:** verdict line; removed objects and columns with dependants; new unresolved references and parse failures; downstream columns reached through `columnEdges` (depth ≤ 5); collapsed full counts. Capped at 60,000 characters with an explicit "N more" line, because GitHub rejects bodies over 65,536.
- **New finding `column_type_changed`:** a column whose data type changed and that has dependants. `--fail-on` gains `type-changes`; existing modes keep their meaning.
- **Escaping:** object names come from the pull request, so names go in code spans with backticks, pipes, HTML and `@` neutralised.
- **Workflow (`examples/lineage-diff.yml`):** one comment per pull request, found by a hidden marker and edited in place, posted with `gh api` and the built-in `GITHUB_TOKEN`. Only the comment job gets `pull-requests: write`.
- **Forks:** the token is read-only, so the workflow writes the job summary instead. Never switch to `pull_request_target` with a head checkout.

**Acceptance:** golden Markdown fixtures, including hostile object names; a second push edits the comment rather than adding one; the exit code does not depend on whether commenting worked.

## 5. M3: Data dictionary

- **Command:** `noesis-lineage docs -i lineage.json -o docs/lineage [--format md|html] [--schema X]…`. Offline and byte-stable, so the output can be committed and reviewed.
- **Markdown:** `index.md` plus one page per schema and per object: description, columns, keys, read by, written by (triggers included), calls, rules, parse status and known gaps. File names are slugs with a short hash suffix on collision. No name from the graph is used as a raw path.
- **HTML:** one self-contained file with search and the same no-network content security policy as `render`.
- **Descriptions:** `scan --include-descriptions` reads `MS_Description` extended properties and `pg_description`. Off by default, like `--include-sql`, because comments can hold private notes and `share` would upload them.
- **Safety:** the command writes a manifest and deletes only files listed in it. It refuses a non-empty folder that has no manifest.

**Acceptance:** golden output for the existing fixture; two runs are identical; 20,000 objects within 60 s; path traversal and Windows reserved names covered by tests.

## 6. M4: Scheduled scans and drift alerts

**Behaviour:** an editor schedules a saved datasource daily or weekly. There is no time-of-day choice: Hobby runs crons once a day, at any minute of the scheduled UTC hour, and the UI says so. After each run the app diffs against that schedule's previous ready scan and alerts only when something changed.

**Tables** (RLS on, column-level grants, member select, editor write)
- `noesis_lineage_schedules`: `workspace_id`, `datasource_id` (composite FK, cascade), `created_by`, `label`, `schemas`, `cadence` (`daily|weekly`), `day_of_week`, `enabled`, `consent_version`, `notify_on` (`any|findings`), `include_names` (default false), `recipient_ids uuid[]` ≤ 20, `slack_webhook_enc`, `next_run_at`, `last_scan_id`, `failure_count`, `paused_reason`. The encrypted webhook is never selectable by `noesis_app`.
- `noesis_lineage_drift_events`: `workspace_id`, `schedule_id`, `scan_a`, `scan_b`, `summary jsonb` (counts), `findings jsonb` (≤ 50), `delivery_status`. Rows expire with `scan_b`.
- `noesis_lineage_scans.schedule_id` (nullable), plus a unique `(schedule_id, scheduled_for)` so a repeated cron run cannot start a second scan.

**Runner**
1. `/api/cron/lineage-schedules` (`CRON_SECRET`, once a day) claims due rows with `for update skip locked` and starts at most one per workspace, because a workspace may have only one active scan. `next_run_at` advances when a run starts.
2. The scan is created through `createScan` inside `withUserRls(created_by)`, so role, entitlement and quota checks apply on every run.
3. Each step (`catalog`, `parse`, `diff`) is its own HMAC-signed internal request with a 60 s limit, and dispatches the next with `after()`. A broken chain is failed as stale and retried by the next daily run.
4. `diff` reuses the pure TypeScript port in `lineage-viewer/src/analysis`, exported without React. One graph pair per invocation.
5. When any scan in a workspace finishes or fails, manual scans included, it starts that workspace's next due schedule. This drains several schedules from one daily tick.

**Rules**
- A schedule pauses, with a reason and one email to its creator, when the creator loses editor access, the datasource goes inactive, the plan no longer allows it, or three runs fail in a row.
- If a manual scan holds the one-active slot, the schedule stays due and starts when that scan finishes (step 5). It never cancels the manual scan.
- The first run sets the baseline and sends nothing. If the baseline has expired, the run becomes the new baseline and the event says so.
- Hosted graphs hold no SQL, so today a body-only edit is invisible to `diff`. `definitionHash` fixes that; the CLI emits it only with `--include-hash`.
- **Consent version 2:** scheduled scans need standing consent covering repeated reads, the hash and alert delivery. Version 1 stays valid for manual scans only.

**Alerts**
- Email goes to workspace members only, looked up at send time.
- Slack accepts only `https://hooks.slack.com/services/…`, with redirects refused and a 5 s timeout. The URL is encrypted with the existing keyring, shown masked and never logged.
- Alerts contain counts and a link by default. Object names are included only when `include_names` is on, because they leave Noesis.

**Plans:** new `schedules` limit: Free 0, Pro 5, Team 20. Scheduled runs use the existing monthly hosted-scan quota.

**Acceptance:** RLS tests for cross-workspace reads and writes; double cron delivery creates one scan; five due schedules in one workspace all run from one tick; removed creator, expired plan and exhausted quota each pause or skip correctly; Slack URL validation rejects look-alike hosts; no names in alerts or logs by default.

## 7. M5: SQL Agent jobs and SSRS reports

**Order:** jobs first, then SSRS. Each can ship alone. A job step that runs an SSIS package gives `unsupported_statement`, so the gap is visible.

- **SQL Agent:** opt-in `scan --include-jobs`, bound SELECTs on `msdb`. Node `[~agent].[job name]`; T-SQL steps are parsed in the step's database. PowerShell, CmdExec and other steps give `unsupported_statement`.
  - Step commands can contain credentials. Command text is never written to the graph, even with `--include-sql`, and is redacted from `--dump-catalog`.
  - `SQLAgentReaderRole` can list all jobs; a lower role sees only its own, which would silently under-report. The scan must detect this and mark the result partial. **Spike first:** confirm the minimum read-only grant for job steps on a real instance.
- **SSRS (`.rdl`):** `scan-files` reads dataset queries and stored-procedure calls. Node `[~reports].[path]`. Shared datasets resolve when the `.rsd` file is in the folder. Expression-built queries give `variable_unresolved`. Connection strings are never stored.
- **XML input:** standard-library parser, any DOCTYPE or entity declaration rejected, size and depth caps. No new dependency.
- **`unused`:** objects used only by a job or report stop being reported. The notice says which of the two were scanned.

**Acceptance:** fixtures with planted secrets prove none reach any output; entity-expansion files are rejected; insufficient `msdb` rights give a clear partial result.

## 8. Test plan and ownership

| Area | Owner | Tests |
|---|---|---|
| Python catalog, parser, CLI | data-engineer | pytest fixtures and goldens, `mypy --strict`, `ruff`, existing performance budget |
| Contracts, Node catalog, hosted runner | fullstack | Vitest; Python/TypeScript parity on shared fixtures |
| Migration and RLS | db-engineer | RLS suite on the dev project; pushed only after approval |
| Viewer, schedule UI | frontend | Playwright, accessibility in both themes |
| Release checks | qa-engineer, security-reviewer | live SQL Server and PostgreSQL scans for M1; job spike for M5 |

New environment names: one HMAC secret for internal scan steps (M4). No new runtime dependency is planned.

## 9. Decisions and open questions

**Decided by the founder, 2026-12-24**
- **D1. Hosting:** stay on Vercel Hobby. M4 is built for one cron run a day; moving to Pro later only needs a shorter cron interval. The Phase 7 handoff notes that Hobby is non-commercial, so charging for M4 needs this revisited.
- **D2. Schedule limits:** Free 0. Pro 5 and Team 20 are the proposed values, matching the datasource limits. The UI shows projected use of the monthly scan quota.
- **D3. Alerts:** email and Slack in the first M4 release.
- **D4. M5 scope:** SQL Agent jobs and SSRS only. SSIS is out.

**Open**
- **Q1.** Answered: M1 approved on 2026-12-24.
