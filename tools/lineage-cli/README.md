# noesis-lineage

Map SQL Server tables, views, procedures and functions into a lineage graph (`lineage.json`).
Everything runs on your machine. Nothing is uploaded unless you run `noesis-lineage share`
(not part of this build).

```bash
uvx noesis-lineage scan --server localhost --database AdventureWorks2022 --user me -o lineage.json
```

- Read-only: only fixed `SELECT`s against catalog views (`sys.objects`, `sys.sql_modules`,
  `sys.sql_expression_dependencies`, `sys.foreign_keys`, ...) with `ApplicationIntent=ReadOnly`.
- The password comes from a prompt or `NOESIS_MSSQL_PASSWORD`, never from argv.
- Dynamic SQL and parse failures are reported as `partial` / `failed` with a reason.
- `--dump-catalog DIR` also writes the raw catalog (including module SQL) for offline tests.

Development: `uv sync && uv run ruff check && uv run mypy --strict src && uv run pytest`.
Live tests (`uv run pytest -m live_mssql`) need `NOESIS_MSSQL_SERVER/USER/PASSWORD` in the
environment or in the git-ignored `.env.local`.

Licensed under Apache-2.0.
