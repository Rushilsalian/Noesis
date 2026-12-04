# Phase 5 — Hardening, billing and launch

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + `docs/handoffs/phase-4.5-handoff.md`
3. `TechnicalArchitecture.md` §9, §10

Stop if the Phase 4 gate failed.

## Objective
Production-ready Embed and Atlas with paid plans, docs and monitoring; public launch.

## Tasks
| # | Task | Agent | Parallel? |
|---|---|---|---|
| 5.1 | Spec `docs/specs/launch.md` (plans, limits, billing events) | architect | First |
| 5.2 | Billing with Razorpay subscriptions (INR): plans, checkout, webhook route with signature verification, plan stored on `noesis_workspaces` | fullstack | After 5.1 |
| 5.3 | Limit enforcement from `noesis_usage_events` (dashboards, monthly active viewers, Atlas cities) | fullstack | After 5.2 |
| 5.4 | Production Supabase: apply migrations, verify prefix check, RLS tests against production-like data | db-engineer | Parallel |
| 5.5 | Observability: Sentry, structured logs, usage dashboard (built with Noesis Embed itself) | fullstack + frontend | Parallel |
| 5.6 | Full security review: headers/CSP, secrets audit, dependency audit, rate limits, key rotation runbook | security-reviewer | Parallel |
| 5.7 | Docs site and legal pages (terms, privacy policy aligned with India's DPDP Act, acceptable use, Atlas data notice) | architect + frontend | Parallel (legal text reviewed by a professional) |
| 5.8 | Load test: 50 concurrent embed viewers on cached dashboards | qa-engineer | After 5.5 |

## Exit gate
- [ ] Paid subscription end-to-end in Razorpay test mode, then live (I approve)
- [ ] Production deployments live on custom domains
- [ ] Security review PASS with no high findings open
- [ ] Load test within budgets
- [ ] Docs and legal pages published

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-5-handoff.md`. Include production URLs, plan definitions, security findings status, load results. "Start here" → `prompts/phase-6-growth.md`.
