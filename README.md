# Noesis starter kit

Noesis = **Lineage** (open-source SQL Server lineage) + **Embed** (embedded dashboards for SaaS) + **Atlas** (real-estate market maps).
Hosting: Vercel. Database: shared Supabase Postgres (all objects prefixed `noesis_`). No Docker.

```
noesis/
├── CLAUDE.md                  rules for Claude Code
├── Overview.md                customer-facing explanation
├── TechnicalArchitecture.md   system design
├── Execution.md               phases + agent model
├── supabase/migrations/       core schema (noesis_ prefix, RLS on every table)
├── .claude/agents/            9 subagents
├── .claude/commands/          /phase /spec /build /gate /handoff
├── prompts/                   setup + phases 0–6
└── docs/handoffs/             TEMPLATE.md, INDEX.md
```

## Start

1. Install Git and Claude Code. Everything else is installed by the setup prompt.
2. Create the repo and copy this kit into it:
   ```bash
   mkdir noesis && cd noesis && git init
   # copy kit contents here
   claude
   > /phase setup-local-environment
   ```
3. Then, in a fresh session for each phase:
   ```
   > /phase 0-foundation
   > /phase 1-lineage
   ...
   ```
4. Ending a session mid-phase: `> /handoff <phase>`.

Run `/agents` inside Claude Code to confirm the subagents loaded.

## Database note
The migration was tested on Postgres 16 with PostGIS and Supabase auth stubbed. Apply it to your **dev** Supabase project first (`pnpm supabase db push`) and review the result before production.
