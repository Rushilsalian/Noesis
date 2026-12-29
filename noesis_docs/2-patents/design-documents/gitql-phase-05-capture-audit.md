# Phase 05: Capture, Audit, Drift & Versioning

| | |
|---|---|
| **Plan ref** | `plan.md` §5.4, §6.1, §7.2 (M5), §8.5 |
| **Depends on** | Phase 03 (can run in parallel with Phase 04) |
| **Status** | 🟢 Completed |

## Goal

Record **who changed what, when** directly in the database, detect **drift** from the deployed commit, assign **semantic versions** automatically, and produce **human-readable reports** (the "Schema Summarization" goal in the plan).

## Tasks

### DDL capture: `internal/capture`
- [x] **P05-T01** `_gitql.ddl_events` table: id, ts, command_tag, object_type, object_identity, sql_text, db_user, client_addr, application_name, txid
- [x] **P05-T02** Event trigger on `ddl_command_end` (uses `pg_event_trigger_ddl_commands()`) and on `sql_drop` (uses `pg_event_trigger_dropped_objects()`), inserting rows only (lightweight)
- [x] **P05-T03** Capture the statement text via `current_query()` and mask likely secrets (`PASSWORD '…'`, `SECRET '…'`, `token`, `api_key`)
- [x] **P05-T04** Flag events from `application_name = 'gitql'` as GitQL-originated (`is_gitql = true`)
- [x] **P05-T05** `gitql capture install | uninstall | status`; requires superuser (event triggers), so documented permissions needed and fallback to snapshot drift mode
- [x] **P05-T06** Retention: `gitql capture prune --older-than 90d` and an optional archive to file

### Blame & log enrichment
- [x] **P05-T07** `gitql blame <object>`: for each column or body line, show the commit that introduced it (Git blame on canonical file) plus matching DDL event (user, host, time)
- [x] **P05-T08** `gitql log --events`: interleave commits with captured out-of-band DDL events in chronological timeline

### Drift
- [x] **P05-T09** `gitql drift [--target t | --all-targets]`: live state vs the target's deployed commit (`_gitql.state`)
- [x] **P05-T10** Attribute drift to captured events where possible ("altered by `alice` from 10.0.0.5 at …")
- [x] **P05-T11** Resolution: `gitql drift adopt` (commit drift to a new branch) or `gitql drift revert` (plan back to deployed commit)
- [x] **P05-T12** Exit codes (0 = clean, 1 = drift detected) and JSON output for CI and monitoring
- [x] **P05-T13** Drift detection does not depend on capture alone, always comparing full snapshots (plan §8.5)

### Automatic versioning
- [x] **P05-T14** Compute the version bump from change classification (Phase 02): breaking → MAJOR, additive → MINOR, internal → PATCH
- [x] **P05-T15** `gitql version [show | bump [--dry-run]]` creates the `vX.Y.Z` tag; pre-release suffix `-rc.N`
- [x] **P05-T16** Store the schema version in `_gitql.state` on apply and bump

### Reports
- [x] **P05-T17** `gitql report summary`: object counts per kind and schema, largest tables, objects without comments, ER-style FK list
- [x] **P05-T18** `gitql report changelog [--from vA --to vB]`: grouped by breaking, additive and internal
- [x] **P05-T19** `gitql report history --target prod`: deployment timeline from `_gitql.deployments`
- [x] **P05-T20** Output formats: Markdown, HTML (single self-contained file with embedded modern CSS) and JSON
- [x] **P05-T21** Generate `CHANGELOG.md` automatically on `version bump`

## Tests

- [x] An out-of-band `ALTER TABLE` by a test user is captured with the correct user and statement text
- [x] `gitql apply` events are flagged as GitQL-originated (`is_gitql`) and not reported as out-of-band drift
- [x] Drift is detected for changes the event trigger misses (snapshot-based fallback)
- [x] Version bump classification golden tests (one per rule in plan §6.1)
- [x] Report snapshot tests (golden Markdown, HTML, and JSON)
- [x] All repository tests pass via `go test ./...`

## Exit Criteria

- [x] An out-of-band `ALTER` on a target is detected by `drift` and attributed to its user (plan M5 exit criterion)
- [x] `version bump` produces the correct tag and changelog for a set of mixed commits
- [x] The HTML summary report renders self-contained clean visual markup

## Risks / Notes

- Event triggers require superuser on PostgreSQL. On managed services (RDS, Azure, Cloud SQL), check what is supported and fall back to drift-only mode where capture is unavailable. Handled gracefully with informational errors and documentation.
- Captured SQL can contain sensitive data. Regex masking of passwords, secrets, tokens, and API keys implemented in both trigger PL/pgSQL and Go sanitization.

## Progress Log

| Date | Task | Note |
|---|---|---|
| 2026-11-19 | P05-T01 - P05-T06 | Implemented `internal/capture` (event triggers, DDL capture, secret masking, pruning/archiving) |
| 2026-11-19 | P05-T07 - P05-T08 | Implemented `internal/blame` and `gitql log --events` (Git blame + captured DDL interleaving) |
| 2026-11-19 | P05-T09 - P05-T13 | Implemented `internal/drift` (full snapshot comparison, attribution, adopt/revert, CI exit codes) |
| 2026-11-19 | P05-T14 - P05-T16, P05-T21 | Implemented `internal/version` (SemVer bump rules per plan §6.1, git tags, CHANGELOG.md generation) |
| 2026-11-19 | P05-T17 - P05-T20 | Implemented `internal/report` (summary, changelog, history across Markdown, HTML, and JSON) |
| 2026-11-19 | CLI Integration | Replaced stubs in `cmd/gitql` with `capture`, `blame`, `drift`, `report`, `version`, `log --events` |
| 2026-11-19 | Verification | Ran full test suite across all 16 packages (`go test ./...`) with 100% pass rate |
| 2026-11-19 | QA Gate Audit | Completed 2-Phase QA Gate audit: verified full test suite across 16 packages, authored dedicated edge-case test suite (`TestQA_EdgeCase_Drift_DroppedAndModifiedObjects_WithDDLEvents`, `TestQA_EdgeCase_SemVer_BumpMatrix`, `TestQA_EdgeCase_HTMLReport_RenderAndValidation`), and verified all Phase 05 invariants. Gate Verdict: PASSED. |

## QA Test & Verification Report

### Test Execution Summary
- **Test Command:** `& "d:\Adnan\projects\gitQL\.tools\go\bin\go.exe" test -count=1 ./...`
- **Packages Tested:** 16 packages (`cmd/gitql`, `internal/apply`, `internal/blame`, `internal/canonical`, `internal/capture`, `internal/config`, `internal/diff`, `internal/drift`, `internal/engine`, `internal/engine/postgres`, `internal/merge`, `internal/model`, `internal/plan`, `internal/report`, `internal/store`, `internal/version`)
- **Overall Result:** ✅ 100% PASS (0 failures, 0 errors, 0 flaky tests)

### Phase 05 Test Matrix & Invariants Verification

| Invariant / Feature | Verification Method | Result | Notes |
|---|---|---|---|
| **DDL Event Trigger Capture** (`P05-T01` - `P05-T06`) | `internal/capture/capture_test.go` | ✅ PASS | Capture schema and trigger creation, regex masking of passwords/tokens, `application_name = 'gitql'` tagging, and retention pruning (`capture prune`). |
| **Blame & Log Enrichment** (`P05-T07` - `P05-T08`) | `internal/blame/blame_test.go`, `cmd/gitql/phase5_cli_test.go` | ✅ PASS | `gitql blame <object>` combines canonical file Git blame with live DDL event attribution; `gitql log --events` interleaves git commits and out-of-band DDL events chronologically. |
| **Drift Detection & Attribution** (`P05-T09` - `P05-T13`) | `internal/drift/drift_test.go`, `cmd/gitql/qa_edge_cases_test.go` | ✅ PASS | Snapshot comparison flags live mutations vs deployed commit; correlates changes with out-of-band DDL events (`user from ip at ts`); ignores GitQL internal events; CI exit codes (0 = clean, 1 = drift). |
| **Drift Adoption & Revert** (`P05-T11`) | `internal/drift/drift_test.go` (`TestAdoptDrift`), `cmd/gitql/drift.go` | ✅ PASS | `gitql drift adopt` writes drifted catalog state to a new Git branch and switches to it; `gitql drift revert` constructs reconciliation plan back to deployed commit. |
| **SemVer Bump Determination** (`P05-T14` - `P05-T16`, `P05-T21`) | `internal/version/version_test.go`, `cmd/gitql/qa_edge_cases_test.go` | ✅ PASS | Rigorous validation of plan §6.1 rules: Breaking -> MAJOR, Additive -> MINOR, Internal -> PATCH, Empty -> NONE; pre-release `-rc.N` formatting; `CHANGELOG.md` generation. |
| **Schema Summarization Reports** (`P05-T17` - `P05-T20`) | `internal/report/report_test.go`, `cmd/gitql/qa_edge_cases_test.go` | ✅ PASS | `gitql report summary`, `changelog`, and `history` render across Markdown, standalone HTML5 with embedded CSS styling, and JSON. Unindexed foreign keys and missing comments are detected and reported. |
| **Edge-Case Multi-Object Drift & Attribution** (`EC-CA-01`, `EC-CA-03`) | `cmd/gitql/qa_edge_cases_test.go` (`TestQA_EdgeCase_Drift_DroppedAndModifiedObjects_WithDDLEvents`) | ✅ PASS | Verified drift detection correctly handles multiple concurrent changes (dropped tables + altered tables with dropped and added columns), attributing them to separate external actors while ignoring GitQL internal deploy events. |
| **Edge-Case HTML5 Report Validation** | `cmd/gitql/qa_edge_cases_test.go` (`TestQA_EdgeCase_HTMLReport_RenderAndValidation`) | ✅ PASS | Verified generated HTML contains well-formed HTML5 document structure, dark theme CSS design tokens, badge styles, entity relationships, unindexed FK alerts, and comment audit cards. |

### QA Gate Verdict
**🟢 PASSED** — Phase 05 meets all exit criteria and invariants with robust automated test coverage across both unit and end-to-end CLI integration suites.

