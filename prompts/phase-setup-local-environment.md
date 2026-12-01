# Setup — Local development environment (no Docker)

Run once per machine before Phase 0.

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` (skip if setup is already done on this machine)

## Objective
Make this machine able to build Noesis locally and deploy to Vercel, with Supabase as the remote database. **Do not install or use Docker.**

## Ground rules for Claude
- Detect first; skip anything already installed at a suitable version.
- Ask before every install and show the exact command (one approval per tool).
- Steps needing admin rights, a GUI installer, a browser login or a reboot: print the instructions, then wait for my confirmation.
- Never disable security features to make an install work. If an install fails twice, stop and report.
- Secrets go only in `.env.local` files (git-ignored), never in tracked files.

## Step 1 — Detect
Record: OS + version, CPU architecture, RAM, free disk, and versions of `git`, `node`, `pnpm`, `python`/`python3`, `uv`, `supabase`, `vercel`, `sqlcmd`, and installed ODBC drivers.

Minimums: 8 GB RAM (16 GB recommended), 15 GB free disk.

## Step 2 — Core toolchain (all OS)
| Tool | Version | Install |
|---|---|---|
| Git | any recent | Windows: `winget install -e --id Git.Git` · macOS: `brew install git` · Linux: package manager |
| Node.js | 20 LTS or newer | Windows: `winget install -e --id OpenJS.NodeJS.LTS` · macOS: `brew install node@20` · Linux: nvm (`nvm install 20`) |
| pnpm | latest | `corepack enable && corepack prepare pnpm@latest --activate` |
| Python | 3.12 | `uv python install 3.12` after installing uv |
| uv | latest | official installer from astral.sh (PowerShell on Windows, shell script on macOS/Linux) |
| Supabase CLI | latest | add as a dev dependency in Phase 0 (`pnpm add -D supabase -w`) and run with `pnpm supabase …`; or Windows `scoop`, macOS `brew install supabase/tap/supabase` |
| Vercel CLI | latest | `pnpm add -g vercel` |

**Do not** run `supabase start`, `supabase db reset` or local `supabase db diff` (they need Docker).

## Step 3 — SQL Server for Lineage testing
Lineage needs a SQL Server to scan during development.

| OS | Option |
|---|---|
| Windows | SQL Server 2022 **Developer** (free for dev/test) or **Express** via Microsoft's installer (GUI, admin; I run it). Then install `sqlcmd` and **ODBC Driver 18 for SQL Server**. |
| Linux (Ubuntu) | Native `mssql-server` package from Microsoft's apt repository + `mssql-tools18` + `msodbcsql18`. |
| macOS | No native SQL Server. Use a free-tier cloud SQL Server (check Azure SQL Database's current free offer) or a Windows/Linux machine on your network. Install ODBC Driver 18 via Microsoft's Homebrew tap. |

Then:
1. Enable SQL authentication and create a login `noesis_dev` (password in `tools/lineage-cli/.env.local`).
2. Restore **AdventureWorks** (download the official `.bak` from Microsoft's sample databases page; restore with SSMS or `sqlcmd`).

## Step 4 — Accounts and access (I do the logins)
1. **GitHub:** create the empty `noesis` repository.
2. **Supabase:** `pnpm supabase login` (browser). Confirm access to the **dev** project of the shared Supabase account and note its project ref. Do not use the production project for development.
3. **Vercel:** `vercel login` (browser). Confirm the team/scope to use.

## Step 5 — Verify
Write `scripts/verify-env.mjs` (Node, cross-platform) and run it. PASS/FAIL per check:
| Check | How |
|---|---|
| Node ≥ 20, pnpm present | `node -v`, `pnpm -v` |
| Python 3.12 + uv | `uv run --python 3.12 python --version` |
| Supabase CLI logged in | `pnpm supabase projects list` lists the dev project |
| Vercel CLI logged in | `vercel whoami` |
| ODBC Driver 18 | `odbcinst -q -d` (macOS/Linux) or registry/`Get-OdbcDriver` (Windows) |
| SQL Server reachable | `sqlcmd -S <server> -U noesis_dev -C -Q "SELECT @@VERSION"` |
| AdventureWorks present | `sqlcmd … -Q "SELECT COUNT(*) FROM AdventureWorks2022.sys.procedures"` |
| No Docker dependency | confirm nothing in the repo references Docker |

## Exit gate
- [ ] `node scripts/verify-env.mjs` → all PASS
- [ ] Supabase dev project ref and Vercel scope recorded (names only) in the handoff
- [ ] AdventureWorks restored and queryable
- [ ] No secrets in tracked files

## Handoff (required)
Run **handoff-writer**:
- File: `docs/handoffs/setup-<machine-name>-handoff.md`
- Include OS/arch/RAM, tool versions, SQL Server option chosen, manual steps I performed, full verify output, quirks.
- Append to `docs/handoffs/INDEX.md`. "Start here" → `prompts/phase-0-foundation.md`.
