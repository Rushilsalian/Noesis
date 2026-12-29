# lineage.json (schemaVersion 1), condensed

Source of truth: `packages/shared/src/lineage.ts` and `tools/lineage-cli/src/noesis_lineage/schema/lineage-graph.v1.schema.json`.

## Top level
`{ schemaVersion: 1, meta, nodes[], edges[], columnEdges?[], rules[] }`

## meta
`toolVersion`, `scannedAt`, `serverVersionHash`, `databaseHash` (sha256 of the lower-cased DB name), `objectCounts {tables, views, procedures, functions, triggers?}`, `parseSummary {ok, partial, failed}`. `serverName` / `databaseName` appear only with `--include-names`.

## Node
| Field | Notes |
|---|---|
| `id` | `[schema].[name]` lower-cased; external: `[db].[schema].[name]` or `[server].[db].[schema].[name]` |
| `type` | `table`, `view`, `procedure`, `function`, `trigger`, `external` |
| `schema`, `name` | Original casing |
| `columns?` | `{name, dataType, nullable}[]` |
| `primaryKey?` | Tables only: column names in key order |
| `rowCount?` | Only with `--row-counts` |
| `parseStatus?` | Views, procedures, functions and triggers: `ok` / `partial` / `failed` |
| `trigger?` | Triggers only: `{timing: before\|after\|instead_of, events[], enabled}` |
| `parseIssues?` | `{code, message, line?}[]` |
| `sql?` | Only with `--include-sql` |

## Edge (data-flow direction)
| `kind` | from → to |
|---|---|
| `reads` | table/view → module that reads it |
| `writes` | module → table it writes |
| `calls` | caller → callee |
| `fk` | child table → parent table |
| `fires` | table/view → trigger that runs when it is written |
| `references` | module → object; **direction unknown** (dependency fallback) |

`source`: `parsed` (from the SQL), `dependency` (from the catalog's dependency view), `catalog` (foreign keys, triggers). `columns?` lists the columns involved.
`foreignKeys?` (`fk` edges only) lists every key between the two tables: `{name?, columns[], refColumns?[]}`; `refColumns` pairs with `columns` by position.

## Column edge
`{fromNode, fromColumn, toNode, toColumn, kind: direct|transform|aggregate, expression?}`

## Rule
`{nodeId, kind: filter|join|aggregation, sql (normalised), tables[], columns[], statementIndex}`

## Parse issue codes
| Code | Meaning |
|---|---|
| `dynamic_sql` | Non-literal `EXEC`/`sp_executesql`; targets unknown |
| `parse_error` | A statement could not be parsed |
| `unsupported_statement` | Parsed but not modelled |
| `encrypted` | Module is `WITH ENCRYPTION`; no code to read |
| `unresolved_reference` | Name did not resolve to a catalog object |
| `dependency_fallback` | Edges filled in from the dependency catalog |
| `temp_table_unresolved` | A `#temp` / `@table` source could not be traced |
| `truncated` | Output was capped |
