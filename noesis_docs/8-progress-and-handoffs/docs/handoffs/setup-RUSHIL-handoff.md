# Setup handoff — Local development environment (machine RUSHIL)

- **Date:** 2026-12-01
- **Status:** PARTIAL (all checks PASS except SQL Server / AdventureWorks, deferred to Phase 1 by explicit user decision)
- **Branch / last commit:** n/a — `D:\Rushil\noesis` is NOT yet a git repository (`git status` → "fatal: not a git repository"); no commits exist. `git init` and `origin` = `https://github.com/Rushilsalian/Noesis.git` are to be done at the start of Phase 0.
- **Vercel:** preview n/a · production n/a (no project created or deployed yet)
- **Latest migration applied:** none

## 1. Summary
Machine RUSHIL can now build Noesis locally and reach Supabase (remote dev project) and Vercel, with no Docker use by the repo. `scripts/verify-env.mjs --defer-sql` reports 8 PASS, 0 FAIL, 2 DEFER. SQL Server for Lineage testing is deferred to the start of Phase 1: no engine instance was found on RUSHIL, so AdventureWorks is not restored and the "all PASS" gate is not fully met.

## 2. Exit gate results
| Criterion (from the phase prompt) | Result | Evidence (command → output) |
|---|---|---|
| `node scripts/verify-env.mjs` → all PASS | PARTIAL: 8 PASS, 2 DEFER (SQL) | `NOESIS_SUPABASE_DEV_REF=whegskwiqjcllpwkfiro node scripts/verify-env.mjs --defer-sql` → "8 passed, 0 failed, 2 deferred", exit 0. Full output in section 10. Without `--defer-sql` the SQL checks have NOT been run. |
| Supabase dev project ref and Vercel scope recorded (names only) | PASS | Supabase: project "Rushil-dev", ref `whegskwiqjcllpwkfiro`, ap-southeast-2. Vercel: user `rushilsalian`, scope `rushil-salians-projects` (Hobby). See section 5. |
| AdventureWorks restored and queryable | NOT RUN (deferred to Phase 1 by user) | No SQL Server engine found on RUSHIL (no MSSQL* service, no registry instance names, no LocalDB; only SQLBrowser (stopped) and SQLWriter services). |
| No secrets in tracked files | PASS | No `.env*` files exist under `D:\Rushil\noesis` (`find . -name ".env*"` → no output). Grep for JWT (`eyJ…`), `sbp_…`, `gh[pousr]_…`, `sk_live`, `service_role=…` patterns → no files. `.gitignore` ignores `.env*` except `.env.example`. Repo is not yet under git, so "tracked" is vacuously true; re-check at first commit. |

## 3. What was built
| Area | Files / paths | Notes |
|---|---|---|
| Env verification | `scripts/verify-env.mjs` | Checks per setup prompt Step 5. `--defer-sql` reports the two SQL checks as DEFER. SQL password is passed via the `SQLCMDPASSWORD` env var, never on the command line. Dev ref via `NOESIS_SUPABASE_DEV_REF`. |
| Git hygiene | `.gitignore` | Ignores `.env*` (except `.env.example`), `node_modules`, build output, `.vercel`, `supabase/.temp`, `*.bak`, Python caches. |
| Tools installed (each user-approved) | uv 0.13.10 (official astral.sh PowerShell installer, to `C:\Users\Admin\.local\bin`); Python 3.12.16 (`uv python install 3.12`); Vercel CLI 68.0.0 (`npm install -g vercel`); GitHub CLI 2.106.0 (`winget install -e --id GitHub.cli`, run via `%LOCALAPPDATA%\Microsoft\WindowsApps\winget.exe` since winget is not on PATH in the agent shell) | `pnpm add -g vercel` failed with `ERR_PNPM_NO_GLOBAL_BIN_DIR`; user chose npm over `pnpm setup`. |
| Pre-existing | git 2.54.0.windows.1; node v24.18.0 (nvm4w, `C:\nvm4w\nodejs`); pnpm 10.34.9; corepack 0.35.0; system Python 3.14.6 (`C:\Python314`); sqlcmd 17.0.1000.7 (ODBC-based); ODBC Driver 17 and 18 for SQL Server; Docker Desktop 29.9.3 (installed on the machine, not used or referenced by the repo) | |
| Supabase CLI | not globally installed; run via `npx supabase@latest` (v3.4.0) | Phase 0 task 0.2 adds it as a root dev dependency. |

Machine: Windows 11 Pro 10.0.26200, AMD64, 31.7 GB RAM, free disk C: 57.6 GB, D: 156.8 GB (meets 8 GB RAM / 15 GB disk minimums).

Manual steps performed by the user: `npx supabase@latest login`; `vercel login`; created public GitHub repo `https://github.com/Rushilsalian/Noesis` (`git ls-remote` succeeded, repo empty).

## 4. Database changes
| Object (`noesis_…`) | Type | RLS / policies |
|---|---|---|
| none | n/a | n/a |

Supabase project is not linked yet (Phase 0 task 0.4).

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| Supabase dev project = "Rushil-dev", ref `whegskwiqjcllpwkfiro`, ap-southeast-2 | User choice | The account's other project (ref `quuayvprtbwwvfkufyqc`, ap-south-1) must NOT be used for Noesis dev |
| Vercel scope = `rushil-salians-projects` (Hobby), user `rushilsalian` | User's account | n/a |
| SQL Server deferred to start of Phase 1 | Explicit user decision; user says SQL Server is installed but no engine instance was found on RUSHIL | Installing SQL Server Developer/Express now |
| Vercel CLI via npm global | `pnpm add -g` failed (no global bin dir) | Running `pnpm setup` |
| Supabase CLI via `npx` for now | Avoids global install; Phase 0 adds a dev dependency | Global install |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| Vercel CLI installed with `npm install -g` instead of `pnpm add -g vercel` | `ERR_PNPM_NO_GLOBAL_BIN_DIR` | No (prompt not changed) |
| SQL Server step (Step 3), AdventureWorks exit-gate item and an all-PASS verify run not completed | User deferred to Phase 1 | No |
| `docs/handoffs` file named `setup-RUSHIL-handoff.md` (not the `-partial-<date>` form) | File name specified by the requester; status is recorded as PARTIAL inside | n/a |

## 7. Tests and reviews
- Unit / E2E / RLS: n/a (no application code yet)
- code-reviewer: n/a · security-reviewer: n/a

## 8. Environment variables
Names only:
- `NOESIS_SUPABASE_DEV_REF` — read by `scripts/verify-env.mjs`; set per shell invocation (not persisted).
- `SQLCMDPASSWORD` — used by `scripts/verify-env.mjs` for sqlcmd; set per invocation only.
- Planned in `tools/lineage-cli/.env.local` (git-ignored, not yet created): `NOESIS_MSSQL_SERVER`, `NOESIS_MSSQL_USER`, `NOESIS_MSSQL_PASSWORD`.

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| SQL Server not located/available; `noesis_dev` login and AdventureWorks2022 not set up; verify-env SQL checks not run | Medium (blocks Lineage work in Phase 1) | `tools/lineage-cli/.env.local` (to create) | At start of Phase 1: confirm where SQL Server runs, create `noesis_dev` login, restore AdventureWorks2022, rerun `node scripts/verify-env.mjs` without `--defer-sql` |
| Project directory not a git repo; no commits | Medium | `D:\Rushil\noesis` | Phase 0: `git init`, add remote `https://github.com/Rushilsalian/Noesis.git`, first commit and push |
| ~~GitHub CLI not authenticated~~ RESOLVED 2026-12-01 | — | machine | User ran `gh auth login --web`; verified `gh auth status` → logged in as Rushilsalian (keyring), scopes gist, read:org, repo, workflow |
| pnpm global bin dir not configured | Low | machine | Only needed for `pnpm add -g`; run `pnpm setup` if ever required |
| Vercel Hobby plan is for non-commercial use | Low (flag for Phase 5) | Vercel scope `rushil-salians-projects` | Upgrade plan before commercial launch |
| Supabase Auth redirect URLs are shared with other projects on the account | Low | Supabase dashboard | Add new URLs only; never remove existing ones |

## 10. How to run
Verbatim output of the re-verification run on 2026-12-01 (`NOESIS_SUPABASE_DEV_REF=whegskwiqjcllpwkfiro node scripts/verify-env.mjs --defer-sql`):

```text
PASS  Node >= 20                     v24.18.0
PASS  pnpm present                   10.34.9
PASS  uv present                     uv 0.13.10 (e3e7c1eac 2026-11-24 x86_64-pc-windows-msvc)
PASS  Python 3.12 via uv             Python 3.12.16
PASS  Supabase CLI logged in         dev project whegskwiqjcllpwkfiro listed
PASS  Vercel CLI logged in           logged in
PASS  ODBC Driver 18 for SQL Server  installed
DEFER SQL Server reachable           deferred to Phase 1 (--defer-sql)
DEFER AdventureWorks present         deferred to Phase 1 (--defer-sql)
PASS  No Docker dependency in repo   none found

8 passed, 0 failed, 2 deferred
```
Exit code 0.

GitHub CLI check:
```text
$ gh --version
gh version 2.106.0 (2026-11-25)
https://github.com/cli/cli/releases/tag/v2.106.0
$ gh auth status
You are not logged into any GitHub hosts. To log in, run: gh auth login
```

Update 2026-12-01 (after user ran `gh auth login --hostname github.com --git-protocol https --web`), re-verified from the agent session:
```text
$ gh auth status
github.com
  ✓ Logged in to github.com account Rushilsalian (keyring)
  - Active account: true
  - Git operations protocol: https
  - Token scopes: 'gist', 'read:org', 'repo', 'workflow'
```

Re-run (bash; in PowerShell use `$env:NOESIS_SUPABASE_DEV_REF="whegskwiqjcllpwkfiro"` first):
```bash
cd D:/Rushil/noesis
NOESIS_SUPABASE_DEV_REF=whegskwiqjcllpwkfiro node scripts/verify-env.mjs --defer-sql
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `prompts/phase-0-foundation.md`.
2. First task: Phase 0 begins with `git init`, `git remote add origin https://github.com/Rushilsalian/Noesis.git`, first commit and push (confirm `.gitignore` first; no `.env*` files). Then follow task 0.2 (add Supabase CLI as root dev dependency) and task 0.4 (link to ref `whegskwiqjcllpwkfiro`).
3. Watch out for:
   - Use Supabase ref `whegskwiqjcllpwkfiro` only; never `quuayvprtbwwvfkufyqc`. The database is shared, so prefix everything `noesis_`.
   - No Docker: Docker Desktop is installed on RUSHIL but must not be used (`supabase start`, `db reset`, local `db diff` are forbidden).
   - GitHub CLI is authenticated (Rushilsalian, https). In shells started before the install, gh may not be on PATH; use `C:\Program Files\GitHub CLI\gh.exe`.
   - SQL Server is deferred; before any Lineage work (Phase 1 start), locate/install the engine, create `noesis_dev`, restore AdventureWorks2022, and rerun verify-env without `--defer-sql`.
   - Do not remove existing Supabase Auth redirect URLs; add only.
