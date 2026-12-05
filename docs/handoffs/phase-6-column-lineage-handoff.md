# Phase 6.4 Mini-Handoff — Column-Level Lineage & Impact Analysis

**Date:** 2026-12-05  
**Status:** COMPLETE  
**Spec:** [column-lineage-impact.md](../specs/column-lineage-impact.md)

---

## 1. Summary of Implementation

### Shared Schema & JSON Schema (`@noesis/shared` + Python validator)
- Extended [packages/shared/src/lineage.ts](../../packages/shared/src/lineage.ts) with `LINEAGE_MAX_COLUMN_EDGES` (`500_000`), `ColumnEdgeKind` (`direct | transform | aggregate`), `ColumnLineageEdge`, and optional `columnEdges` on `LineageGraph` (validated in `.superRefine(...)` so every `fromNode` and `toNode` exists in `graph.nodes`).
- Regenerated both committed Draft 2020-12 JSON Schemas identically via `pnpm -F @noesis/shared gen:lineage-schema`.
- Mirrored `columnEdges` cross-reference checks inside [tools/lineage-cli/src/noesis_lineage/validate.py](../../tools/lineage-cli/src/noesis_lineage/validate.py).

### CLI Column Projection Extractor & Offline Impact Command (`tools/lineage-cli`)
- Created [tools/lineage-cli/src/noesis_lineage/parse/columns.py](../../tools/lineage-cli/src/noesis_lineage/parse/columns.py) to extract column-level flow edges across:
  - Views & inline table-valued functions (`SELECT`, CTE chains, derived subqueries, `UNION`),
  - `INSERT INTO ... [(cols)] SELECT ...` (explicit list, catalog positional match, alias fallback),
  - `SELECT ... INTO` targets & `#temp` / `@table` scope propagation across statements,
  - `UPDATE ... SET col = expr FROM ... JOIN ...` alias-resolved assignments,
  - Wildcard expansion (`t.*` / `*`) against known catalog columns.
- Wired column-edge collection into [module.py](../../tools/lineage-cli/src/noesis_lineage/parse/module.py) and deduplicated deterministic `columnEdges` output in [graph.py](../../tools/lineage-cli/src/noesis_lineage/graph.py).
- Created [tools/lineage-cli/src/noesis_lineage/impact.py](../../tools/lineage-cli/src/noesis_lineage/impact.py) and `noesis-lineage impact` subcommand in [cli.py](../../tools/lineage-cli/src/noesis_lineage/cli.py) for offline `--column`, `--direction down|up|both`, and `--json` blast-radius queries.
- Regenerated [lineage.json](../../tools/lineage-cli/tests/fixtures/expected/lineage.json) via `tests/regen_golden.py` and added unit + CLI coverage in [test_column_lineage.py](../../tools/lineage-cli/tests/test_column_lineage.py).

### Interactive Viewer Impact Panel (`@noesis/lineage-viewer`)
- Added [packages/lineage-viewer/src/impact.ts](../../packages/lineage-viewer/src/impact.ts) (`listImpactColumns`, `traceColumnImpact`) with cycle-safe BFS and direct/transform/aggregate summary counts.
- Added interactive column impact buttons + "Column impact" panel in [detail-panel.tsx](../../packages/lineage-viewer/src/components/detail-panel.tsx) and affected-node dimming/highlighting in [lineage-viewer-core.tsx](../../packages/lineage-viewer/src/lineage-viewer-core.tsx).

---

## 2. Verification Results

| Check | Scope | Result |
|---|---|---|
| `uv run --directory tools/lineage-cli pytest -q` | Python parser, CLI, golden, import guard, column lineage | Passed (`222 passed, 2 deselected` — ODBC live tests excluded by default marker) |
| `uv run --directory tools/lineage-cli mypy src` | Strict typecheck across 22 Python files | Passed (`0` issues) |
| `uv run --directory tools/lineage-cli ruff check src tests` | Python lint & formatting | Passed (`All checks passed!`) |
| `pnpm vitest run packages/shared packages/lineage-viewer` | Zod contracts, JSON schema parity, viewer layout & impact tests | Passed (`22` files, `339` tests) |
| `pnpm -F @noesis/shared typecheck && pnpm -F @noesis/lineage-viewer typecheck` | TypeScript strict typecheck | Passed |
| `pnpm -F @noesis/lineage-viewer lint && pnpm check:no-hex` | ESLint & design-token hex guard | Passed (`0` findings) |

