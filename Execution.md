# Noesis — Execution Plan

> Phase plan and multi-agent Claude Code setup.
> Companion docs: `Overview.md`, `TechnicalArchitecture.md`, `CLAUDE.md`, `prompts/`.

---

## Part A — Phases

Each phase has its own prompt in `prompts/` with tasks, agents, exit gate and a required handoff. Do not start a phase until the previous handoff shows its gate passed.

| Phase | Prompt | Goal | Duration |
|---|---|---|---|
| Setup | `phase-setup-local-environment.md` | Machine ready: Node, pnpm, Python/uv, Supabase CLI, Vercel CLI, SQL Server for testing. **No Docker.** | 1 day |
| 0 | `phase-0-foundation.md` | Monorepo, Supabase migration applied, auth, CI, both apps deployed to Vercel | 1 week |
| 1 | `phase-1-lineage.md` | Noesis Lineage: CLI on PyPI + viewer + sharing; public launch | 2–3 weeks |
| 2 | `phase-2-embed-core.md` | Embed console: datasources, datasets, query engine, dashboard builder | 3 weeks |
| 3 | `phase-3-embed-sdk.md` | Embed SDK, tokens, tenant isolation, first 2 design partners live | 2 weeks |
| 4 | `phase-4-atlas.md` | Noesis Atlas: licensed data for one city, maps, trends | 3 weeks |
| 5 | `phase-5-launch.md` | Hardening, billing (Razorpay), docs site, public launch of Embed and Atlas | 2 weeks |
| 6 | `phase-6-growth.md` | AI dashboard creation, more connectors and cities, integrations | ongoing |

Commercial validation runs in parallel (human-led):
- Before Phase 2: interview 10 SaaS founders/CTOs; sign 2 Embed design partners.
- Before Phase 4: interview 10 developers/lenders; confirm data sources and willingness to pay for one city.

---

## Part B — Multi-agent model (Claude Code)

### B.1 Roles

| Agent | File | Owns |
|---|---|---|
| architect | `.claude/agents/architect.md` | Specs in `docs/specs/`, contracts, file ownership per task |
| db-engineer | `.claude/agents/db-engineer.md` | `supabase/migrations`, RLS, SQL functions, PostGIS, generated types |
| fullstack | `.claude/agents/fullstack.md` | Next.js route handlers, server logic, `packages/query-engine`, Vercel config |
| frontend | `.claude/agents/frontend.md` | UI in `apps/*`, `packages/charts`, `packages/embed-sdk` |
| data-engineer | `.claude/agents/data-engineer.md` | `tools/lineage-cli` (Python), Atlas ingestion and geodata |
| qa-engineer | `.claude/agents/qa-engineer.md` | Vitest/Playwright/pytest suites, RLS tests, performance checks |
| security-reviewer | `.claude/agents/security-reviewer.md` | Tenant isolation, secrets, RLS, injection, token handling |
| code-reviewer | `.claude/agents/code-reviewer.md` | Every diff before merge |
| handoff-writer | `.claude/agents/handoff-writer.md` | `docs/handoffs/` after each phase or session |

### B.2 Operating rules
1. **Spec before code:** `/spec <feature>` → architect writes `docs/specs/<feature>.md` → human approves.
2. **Contracts and migrations first:** `packages/shared` and `supabase/migrations` changes merge before parallel UI/API work.
3. **Parallel only on disjoint files**, each workstream in its own git worktree and branch.
4. **Gates before merge:** `/gate` → tests → code-reviewer → security-reviewer (when auth, RLS, tokens, datasources, query engine or migrations change) → qa-engineer.
5. **Every phase ends with a handoff** written by handoff-writer from verified facts.
6. **Database changes only via migrations**, only `noesis_` objects, reviewed by db-engineer and security-reviewer.

### B.3 Standard loop
```
/spec <feature>   → approve
/build <feature>  → implementers in parallel worktrees
/gate             → tests, reviews
merge             → Vercel preview checked → main → production deploy
/handoff <phase>  → at phase end or before ending a session
```

### B.4 Parallel worktrees
```bash
git worktree add ../noesis-api -b feat/embed-query
git worktree add ../noesis-ui  -b feat/dashboard-builder
cd ../noesis-api && claude      # separate session per worktree
# after merge
git worktree remove ../noesis-api
```

### B.5 Definition of done
- [ ] Spec matches implementation
- [ ] Lint, typecheck, unit tests green; e2e green for touched flows
- [ ] Migrations: prefixed, RLS enabled, policies tested, types regenerated
- [ ] code-reviewer APPROVE; security-reviewer PASS where required
- [ ] Vercel preview deployment checked
- [ ] Docs updated if behaviour or architecture changed
