# Feature 6.4 Spec: Column-Level Lineage & Impact Analysis

**Status:** Approved (Phase 6 Autonomous Execution)  
**Target packages:** `@noesis/shared`, `tools/lineage-cli`, `@noesis/lineage-viewer`

---

## 1. Goal & Scope

Extend Noesis Lineage from table/module-level dependency edges (`reads`, `writes`, `calls`, `fk`, `references`) to **column-level lineage edges** and **transitive impact analysis**:
1. Extract source-column → target-column edges (`direct`, `transform`, `aggregate`) from SQL ASTs (`SELECT` projections in views/inline TVFs, `INSERT INTO ... SELECT`, `SELECT ... INTO`, `UPDATE ... SET = ...`, CTE chains, `UNION` branches, and wildcard expansion against known catalog columns).
2. Store column edges in `LineageGraph.columnEdges` (backwards-compatible optional array on `schemaVersion: 1`, strictly schema-validated in Zod, Draft 2020-12 JSON Schema, and Python `validate.py`).
3. Expose `noesis-lineage impact <node-or-table> [--column <name>] [--direction down|up|both]` CLI command to inspect transitive blast radius offline.
4. Expose `computeColumnImpact()` / `computeNodeImpact()` in `@noesis/lineage-viewer` and an interactive **"Impact" ("What breaks if I change this column?")** inspector + canvas highlight in `DetailPanel` and `LineageViewerCore`.

---

## 2. Schema Changes (`@noesis/shared` + JSON Schema v1)

Add to `packages/shared/src/lineage.ts` (keeping `schemaVersion: 1` and `additionalProperties: false`):

```ts
export const LINEAGE_MAX_COLUMN_EDGES = 500_000;

export const ColumnEdgeKind = z.enum(['direct', 'transform', 'aggregate']);

export const ColumnLineageEdge = z.strictObject({
  fromNode: NodeId,
  fromColumn: z.string().min(1).max(256),
  toNode: NodeId,
  toColumn: z.string().min(1).max(256),
  kind: ColumnEdgeKind,
  expression: z.string().max(500).optional(),
});
```

- `LineageGraph` adds optional `columnEdges: z.array(ColumnLineageEdge).max(LINEAGE_MAX_COLUMN_EDGES).optional()`.
- `LineageGraph.superRefine` verifies `fromNode` and `toNode` exist in `graph.nodes`.
- Run `pnpm -F @noesis/shared gen:lineage-schema` to regenerate both committed JSON Schemas (`packages/shared/schema/lineage-graph.v1.schema.json` and `tools/lineage-cli/src/noesis_lineage/schema/lineage-graph.v1.schema.json`) identically.
- Mirror `columnEdges` cross-reference checks in `tools/lineage-cli/src/noesis_lineage/validate.py` (`check_references`).

---

## 3. SQL Column Extraction (`tools/lineage-cli`)

### 3.1 `noesis_lineage/parse/columns.py`
Pure AST analyzer over `sqlglot` expressions:
- **CTE tracing:** Maintains ordered CTE bindings `{cte_name_lower: {col_lower: list[ColumnOrigin]}}` so multi-CTE pipelines (`WITH a AS (...), b AS (SELECT ... FROM a)`) resolve back to underlying base tables/views.
- **UNION / EXCEPT / INTERSECT:** Merges projections across all set branches positionally/by alias.
- **Statements handled:**
  1. **Views & Inline TVFs:** Top-level `SELECT` / `WITH ... SELECT` projecting into `module_id` itself (`target_self = True` when the statement has no explicit write target and the module is a `view` or `returns_table` function).
  2. **`INSERT INTO target [(col1, col2, ...)] SELECT ...`:** Positional matching against explicit target column list or known target catalog columns; falls back to target alias names if omitted.
  3. **`SELECT ... INTO target`:** Uses `INTO` target table and projected aliases.
  4. **`UPDATE target SET col = expr FROM ...`:** Maps referenced source columns inside `expr` to `target.col`.
- **Classification:**
  - `direct`: bare `exp.Column` pass-through or simple alias (`a.id AS order_id`). Chained `direct` steps stay `direct`.
  - `aggregate`: contains `exp.AggFunc` or `exp.Window`. Dominates `transform` and `direct`.
  - `transform`: any arithmetic, boolean, `CASE`, `CAST`, `COALESCE`, scalar function, or multi-column expression.
- **Wildcards:** `t.*` or bare `*` (single-source) expands against known catalog column metadata `(schema, table) -> [col_name, ...]` when available.

### 3.2 CLI `noesis-lineage impact` Command
```text
noesis-lineage impact --input lineage.json --node <node_id_or_schema.name> [--column <col>] [--direction down|up|both] [--max-depth 20] [--json]
```
- Offline command (zero network imports; passes AST network import guard).
- Walks `columnEdges` (when `--column` is given, or all columns of `--node`) transitively with cycle detection and falls back to object-level `edges` when column edges are absent for downstream calls/references.
- Prints human-readable impact summary (direct vs transitive column hops, kinds, expressions) or deterministic JSON (`--json`).

---

## 4. Viewer Impact Panel & Highlighting (`@noesis/lineage-viewer`)

### 4.1 `packages/lineage-viewer/src/impact.ts`
- `indexColumnEdges(graph)`: builds forward `(nodeId, colLower) -> ColumnLineageEdge[]` and reverse `(nodeId, colLower) -> ColumnLineageEdge[]` adjacency maps, plus `nodeColumnNames(graph, nodeId)` combining schema columns + observed `columnEdges`.
- `traceColumnImpact(index, { nodeId, column, direction = 'down', maxDepth = 16 })`:
  - Returns `{ start, direction, affectedNodes: Set<string>, hops: ColumnImpactHop[], summary: { nodesCount, columnsCount, directCount, transformCount, aggregateCount } }`.
  - Deterministic BFS by `(depth, toNode, toColumn)`, cycle-safe.

### 4.2 UI (`DetailPanel` + `LineageViewerCore`)
- In `DetailPanel` under `Columns`:
  - Make column names interactive buttons (`Show downstream impact` / selected state with semantic `bg-primary/15 text-primary` styling — no hex literals).
  - Render an **"Impact analysis"** section when a column is selected (or quick-pick button for any column), showing downstream ("What breaks if I change this column?") and upstream ("Where does this column come from?") lineage hops with transform badge (`direct` / `transform` / `aggregate`), clickable target node navigation, and a **"Clear impact"** button.
- In `LineageViewerCore`:
  - Highlight all `affectedNodes` + originating node when a column impact trace is active (dimming unrelated nodes just like selection focus).

---

## 5. Verification Plan
- `pnpm -F @noesis/shared gen:lineage-schema` + `pnpm -F @noesis/shared typecheck` + `pnpm vitest run packages/shared`
- `uv run --directory tools/lineage-cli python tests/regen_golden.py` + `uv run --directory tools/lineage-cli pytest -q` + `mypy` + `ruff`
- `pnpm vitest run packages/lineage-viewer`
- `pnpm typecheck`, `pnpm lint`, `pnpm check:no-hex`

