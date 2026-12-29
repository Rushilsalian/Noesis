# Catalog fixtures

Offline stand-ins for a live SQL Server catalog, used by the scan tests (no SQL Server needed).

| File | Contents |
|---|---|
| `adventureworks.json` | The AdventureWorks2022 tables, columns, foreign keys and the two error-logging procedures that `legacy.sql` and the parser tests touch (a subset of the database, in the snapshot format written by `scan --dump-catalog`). |
| `legacy.json` | Tables and columns of schema `legacy` plus hand-written `sys.sql_expression_dependencies` rows for every object in `../legacy.sql` (derived from `../legacy_expected.yaml`). |
| `../legacy.sql` | The module definitions. `SnapshotCatalogSource` turns its `CREATE` batches into module rows; the `WITH ENCRYPTION` module gets a NULL definition, as in `sys.sql_modules`. |

## Attribution

Object, column and foreign-key names and types follow Microsoft's AdventureWorks sample
database ("AdventureWorks2022", https://github.com/microsoft/sql-server-samples, MIT licence,
Copyright (c) Microsoft Corporation). The data here was reconstructed from the public schema by
hand, not copied verbatim: column lists and the `uspLogError` / `uspPrintError` bodies are
abridged, and the row counts are approximate. No row data from AdventureWorks is included.

Regenerate a real snapshot with `noesis-lineage scan ... --dump-catalog <dir>` to compare.
