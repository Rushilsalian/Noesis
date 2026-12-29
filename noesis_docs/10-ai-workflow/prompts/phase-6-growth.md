# Phase 6 — Growth features

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + `docs/handoffs/phase-5-handoff.md`
3. `TechnicalArchitecture.md`

Stop if the Phase 5 gate failed.

## Objective
Grow each product. Every item is its own feature: `/spec` → approve → `/build` → `/gate` → mini-handoff.

## Backlog (prioritise with me before starting)
| # | Feature | Product | Agents |
|---|---|---|---|
| 6.1 | AI dashboard creation: describe a dashboard in words → chart specs generated from the dataset (LLM via Vercel AI SDK; specs validated by Zod, never raw SQL) | Embed | architect, fullstack, frontend, security-reviewer |
| 6.2 | Scheduled email/PDF reports for embedded dashboards | Embed | fullstack, frontend |
| 6.3 | More connectors: BigQuery, Snowflake, ClickHouse | Embed | fullstack, security-reviewer |
| 6.4 | Column-level lineage and impact analysis ("what breaks if I change this column?") | Lineage | data-engineer, frontend |
| 6.5 | Lineage for PostgreSQL functions and views | Lineage | data-engineer |
| 6.6 | Second Atlas city (Pune or Bengaluru) | Atlas | data-engineer, frontend |
| 6.7 | Atlas alerts: new projects or price moves in watched micro-markets | Atlas | fullstack, frontend |
| 6.8 | Build **Patchwire by Noesis** (API changelog watcher + verified PRs; PRD in `docs/products/patchwire.md`) | Patchwire | architect, db-engineer, fullstack, frontend, security-reviewer |
| 6.9 | Build **Tandem by Noesis** (shared live AI agent sessions; PRD in `docs/products/tandem.md`) | Tandem | architect, db-engineer, fullstack, frontend, security-reviewer |
| 6.10 | Build **Nook by Noesis** (1–10 user app cloud; PRD in `docs/products/nook.md`) | Nook | architect, db-engineer, fullstack, frontend, security-reviewer |
| 6.11 | Build **Terra by Noesis** (versioned location data & site-suitability scoring; PRD in `docs/products/terra.md`) | Terra | architect, db-engineer, data-engineer, fullstack, frontend, security-reviewer |

## Exit gate (per feature)
- [ ] Definition of done in `Execution.md` B.5
- [ ] No regressions in existing e2e and security suites

## Handoff (required, per feature)
Run **handoff-writer** → `docs/handoffs/phase-6-<feature-slug>-handoff.md`; append to INDEX; "Start here" names the next feature.
