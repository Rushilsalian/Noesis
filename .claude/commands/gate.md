Run quality gates on the current branch:

1. `pnpm lint && pnpm typecheck && pnpm test`; `pnpm test:e2e` if UI or route handlers changed; `uv run ruff check . && uv run mypy . && uv run pytest` in tools/lineage-cli if it changed.
2. qa-engineer subagent: extend and run tests for the spec's test plan.
3. code-reviewer subagent on `git diff main...HEAD`.
4. security-reviewer subagent if migrations, RLS, auth, API keys, embed tokens, datasources, query engine or secrets changed.
5. Confirm the Vercel preview deployment builds and loads.

Summarise each gate as PASS or FAIL with evidence. Do not merge if any gate fails.
