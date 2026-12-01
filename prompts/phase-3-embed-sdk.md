# Phase 3 — Noesis Embed: SDK and tenant isolation

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + `docs/handoffs/phase-2-handoff.md`
3. `TechnicalArchitecture.md` §5.1, §5.6, §9

Stop if the Phase 2 gate failed.

## Objective
SaaS companies can embed published dashboards in their apps, each end customer seeing only their own data. Two design partners live.

## Tasks
| # | Task | Agent | Parallel? |
|---|---|---|---|
| 3.1 | Spec `docs/specs/embed-sdk.md` (token claims, origins, SDK API, theming) | architect | First |
| 3.2 | API keys: create (shown once), hash + prefix, revoke, last-used | fullstack + frontend | After 3.1 |
| 3.3 | `POST /api/v1/embed-tokens`, `GET /api/v1/embed/dashboards/:id`, `POST /api/v1/embed/query`: JWT verify, audience, expiry ≤ 15 min, allowed origins, rate limits | fullstack | After 3.2 |
| 3.4 | `@noesis/embed`: React component + web component, Shadow DOM, theme tokens, filters API, events (`onLoad`, `onError`, `onFilterChange`), token refresh callback | frontend | Parallel with 3.3 |
| 3.5 | `examples/nextjs-host`: sample SaaS app minting tokens server-side and embedding a dashboard | fullstack | After 3.3, 3.4 |
| 3.6 | Docs pages: quickstart, security model, theming, API reference | architect + frontend | Parallel |
| 3.7 | Security tests: cross-tenant, forged/expired token, wrong audience, origin spoof, query_spec tampering, rate limit | qa-engineer + security-reviewer | After 3.3 |
| 3.8 | Publish `@noesis/embed` to npm (I approve) | frontend | Last |

## Exit gate
- [ ] Example host app on Vercel shows tenant A and tenant B different data from the same dashboard
- [ ] All security tests pass; zero cross-tenant leaks
- [ ] SDK < 150 KB gzipped excluding ECharts; first chart < 1.5 s cached
- [ ] 2 design partners embedded in staging or production (I confirm)
- [ ] security-reviewer PASS; code-reviewer APPROVE

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-3-handoff.md`. Include security test results, SDK version and size, partner status (no partner data). "Start here" → `prompts/phase-4-atlas.md`.
