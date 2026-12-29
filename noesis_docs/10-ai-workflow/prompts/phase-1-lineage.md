# Phase 1 — Noesis Lineage

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + `docs/handoffs/phase-0-handoff.md`
3. `TechnicalArchitecture.md` §4

Stop if the Phase 0 gate failed.

## Objective
Ship the open-source lineage tool: a CLI that scans SQL Server locally and a web viewer that renders the graph, with optional sharing. Launch publicly.

## Tasks
| # | Task | Agent | Parallel? |
|---|---|---|---|
| 1.1 | Spec `docs/specs/lineage.md` incl. graph schema v1 | architect | First |
| 1.2 | `packages/shared/lineage.ts` Zod schema + JSON Schema export for Python | fullstack | After 1.1, merge first |
| 1.3 | Test fixtures: `tools/lineage-cli/tests/fixtures/legacy.sql` with 20 synthetic legacy procs/views (cryptic names, business filters, MERGE, temp tables, dynamic SQL) applied on top of AdventureWorks | data-engineer | Parallel |
| 1.4 | CLI `scan`: catalog extraction, sqlglot parsing, edges (reads/writes/calls/fk), rules per proc, parse status; outputs `lineage.json` | data-engineer | After 1.2 |
| 1.5 | CLI `render`: self-contained `lineage.html` (bundled viewer) for offline sharing | data-engineer + frontend | After 1.6 |
| 1.6 | Viewer `/lineage` in apps/web: open local file (client-side only), React Flow + ELK layout, schema clustering, search, node detail panel (reads/writes/rules), filters, PNG/SVG export | frontend | Parallel with 1.4 |
| 1.7 | Sharing: `noesis-lineage share` (login via device code or token) → upload to `noesis-lineage` bucket + `noesis_lineage_reports` row; viewer route `/lineage/s/[slug]` | fullstack + db-engineer | After 1.6 |
| 1.8 | Packaging: PyPI name `noesis-lineage`, `uvx noesis-lineage` works; publish to TestPyPI first; README with GIF; MIT or Apache-2.0 licence (I decide) | data-engineer | Last |
| 1.9 | Tests: parser unit tests per fixture proc, "no network during scan" test, viewer e2e, 2,000-node render benchmark | qa-engineer | Throughout |

## Exit gate
- [ ] ≥ 90% of fixture procs `ok`, rest `partial`/`failed` with reasons
- [ ] Scan makes zero network calls (test proves it)
- [ ] Viewer renders a 2,000-node graph interactive in < 3 s on a mid-range laptop
- [ ] Share flow works end-to-end; private reports not readable by others (RLS test)
- [ ] Published to TestPyPI and installed with `uvx` on a clean machine; then PyPI (I approve)
- [ ] security-reviewer PASS (share flow, storage); code-reviewer APPROVE

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-1-handoff.md`. Include parse coverage table, benchmark numbers, package versions, viewer URL. "Start here" → `prompts/phase-2-embed-core.md`.
