# Phase 0 — Foundation

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + the setup handoff for this machine
3. `TechnicalArchitecture.md` §2, §3, §7, §11

Stop if no setup handoff exists or its gate failed.

## Objective
A deployable monorepo: both Next.js apps live on Vercel, Supabase Auth working, the core migration applied to the dev project, CI green.

## Tasks
| # | Task | Agent | Parallel? |
|---|---|---|---|
| 0.1 | Spec `docs/specs/foundation.md` | architect | First |
| 0.2 | Monorepo: pnpm workspaces, Turborepo, TS strict base config, ESLint, Prettier, Vitest; folders per architecture §3; `supabase` as root dev dependency | fullstack | After 0.1 |
| 0.3 | `scripts/check-migration-prefix.mjs`: fails if any `create table/type/function/index/trigger/policy` in `supabase/migrations` lacks the `noesis_` prefix, or any bucket lacks `noesis-`; wire into CI | db-engineer | Parallel |
| 0.4 | Apply `supabase/migrations/20261201000000_noesis_core.sql` to the **dev** project (`supabase link`, `supabase db push`); create bucket `noesis-lineage` (private) in a follow-up migration; generate types into `packages/db` | db-engineer | After 0.3 |
| 0.5 | `packages/db`: browser, server (session) and service clients; `packages/shared`: base Zod schemas | fullstack | After 0.4 |
| 0.6 | `apps/web`: Supabase Auth (email OTP + Google), protected `/app` layout, workspace creation (server route using service client: creates workspace + owner membership), empty console shell | fullstack + frontend | After 0.5, parallel UI/API |
| 0.7 | `apps/atlas`: Next.js skeleton sharing auth; placeholder map page | frontend | Parallel |
| 0.8 | Vercel: two projects (`noesis-web`, `noesis-atlas`) with root directories, env vars per environment (names in `.env.example`), preview deploys on PRs | fullstack | After 0.6 |
| 0.9 | GitHub Actions: install, lint, typecheck, test, prefix check (no Docker) | fullstack | After 0.2 |
| 0.10 | RLS tests: users from another workspace and anon cannot read Noesis rows | qa-engineer | After 0.6 |

Note: Supabase Auth settings (redirect URLs) are shared with other projects. Add Noesis URLs without removing existing ones, and list the change in the handoff.

## Exit gate
- [ ] `node scripts/check-migration-prefix.mjs` passes
- [ ] Migration applied to dev; types generated
- [ ] Sign-in → create workspace → see console shell, on the Vercel preview URL
- [ ] Atlas skeleton deployed
- [ ] RLS tests pass; CI green
- [ ] security-reviewer PASS (migration, auth); code-reviewer APPROVE

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-0-handoff.md`. Include Vercel URLs, env var names, applied migrations, auth config changes. "Start here" → `prompts/phase-1-lineage.md`.
