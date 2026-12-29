# Phase 7 handoff — Lineage platform

- **Date:** 2026-12-11
- **Status:** PARTIAL
- **Branch / last commit:** `feat/lineage-platform` @ `4ae1670` (pushed to origin, Rushilsalian/Noesis; not merged to main)
- **Vercel:** preview `https://noesis-lineage-n274waih0-noesis-9835.vercel.app` · production n/a (no production env, no domain). Project `noesis-lineage` (`prj_TpIZ8mvQ1B47PPsfAsvYCKgV4ChA`), team `noesis-9835` (Hobby plan).
- **Latest migration applied:** `20261211000200_noesis_lineage_scans.sql` (applied to Rushil-dev, `whegskwiqjcllpwkfiro`; pushed 2026-12-11 with founder approval)

## 1. Summary
All Phase 7 milestones (M1 to M11) are built and committed on `feat/lineage-platform`. Local gates were run on `4ae1670` and pass. The phase is PARTIAL: nothing is deployed to production, the live hosted-scan check ran only in part, the M9 frame-rate and overview-to-detail budgets were not met in the CI-like browser, and the founder-only release steps (domain, production env, prices, PyPI, Marketplace) are pending. Spec: `docs/specs/lineage-platform.md`.

## 2. Exit gate results
| Criterion | Result | Evidence (command → output) |
|---|---|---|
| Lint | PASS | `pnpm lint` → 20/20 successful |
| Typecheck | PASS | `pnpm typecheck` → 20/20 |
| No-hex colour check | PASS | `pnpm check:no-hex` → 0 findings |
| Unit tests (TS) | PASS | `npx vitest run` → 168 files passed, 4 skipped; 2675 tests passed, 21 skipped |
| CLI tests | PASS | `uv run pytest` (tools/lineage-cli) → 418 passed, 5 deselected |
| CLI types and lint | PASS | `mypy --strict` clean (43 files); `ruff` clean |
| Builds | PASS | `pnpm -F lineage build` and `pnpm -F web build` → compiled successfully |
| lineage-mcp tests | PASS | 36 passed, 1 skipped |
| vscode-lineage tests | PASS | 53 passed |
| Parse function tests | PASS | 19 passed |
| Playwright lineage-large + lineage-viewer | PASS | 4/4 (run by the M9 agent, not re-run by the handoff writer) |
| RLS on dev project | PASS | `lineage-scans.test.ts` 17/17; `lineage.test.ts` + `billing.test.ts` 21/21 |
| L4 check (reports with workspace_id on shared DB) | PASS | 0 reports |
| Python function on Vercel | PASS | Python 3.12, CLI installed from repo path; child process needs `-P` not `-I`; verified on a preview |
| Live hosted scan on preview | PARTIAL | Passed: session cookie auth, workspace create 201 (free), datasource create 201 (encrypted), `/test` unreachable host 502, no consent 400, untested datasource 409 `datasource_inactive`, parse function bad or no signature 401, anonymous 401. NOT RUN: catalog → parse → view, second-active-scan 409, non-member 404. Reason: `NOESIS_DEMO_DATABASE_URL` is empty locally and no reachable read-only Postgres exists; the shared Supabase DB is not scanned (rule 3). Script: `apps/lineage/e2e-live/hosted-scan-live.mjs` |
| Large-graph budgets (M9) | PARTIAL | See bench below: 20k open, 2k open and heap met; overview→detail and pan/zoom fps not met |
| Production deploy and domain | NOT RUN | No production env, no domain |
| CLI 0.2.0, MCP 0.2.0 and VS Code releases | NOT RUN | Founder-only |

M9 bench (4x CPU throttle, headless Chromium, no GPU):

| Metric | Result | Budget | Met |
|---|---|---|---|
| 20k open | 3.5 s | < 4 s | yes |
| 2k open | 0.9 s | < 3 s | yes |
| heap | 53 MB | < 600 MB | yes |
| 500-node schema, standalone | 1.0 s | none | n/a |
| overview→detail | ~20 s throttled; 1.1 to 1.5 s unthrottled | none stated | no |
| pan/zoom fps | 2.8 | >= 45 | no |

A bare sigma control gets 4.7 fps in that browser. Overview→detail and fps need a check on a real GPU.

## 3. What was built
Commits from `git log --oneline main..HEAD`:

| Area | Commit | Notes |
|---|---|---|
| M1 contracts | `61dc5cc` | Zod contracts in packages/shared |
| M2 Lineage app | `2f90c4f`, `0a65b7c` | apps/lineage at lineage.usenoesis.dev; `.vercelignore` keeps local env and build output out of CLI deploys |
| M3 diff, merge, unused | `fe28be9` (CLI), `f774949` (TS + Compare page, Unused panel) | |
| M4 scan-files, scan-dbt | `7668986` | CLI |
| M7 billing | `e535198` | Lineage plans and billing |
| M5 dialects | `ec56869` | MySQL, Oracle, Snowflake; fixtures only |
| M6 variables/parameters | `0936b17` | Column lineage through variables and parameters |
| M10 MCP | `205930a` | PyPI release prep and analysis tools |
| M8 hosted scans | `68bea6b` | Includes `apps/lineage/api/lineage_parse.py` (HMAC-authenticated parse function, rule 2 exception) |
| DB types | `f4b63d9` | packages/db types regenerated |
| M11 VS Code extension | `37bdd47` | tools/vscode-lineage; see `tools/vscode-lineage/PUBLISHING.md` |
| M9 large graphs | `4ae1670` | Viewer speed for large graphs |

## 4. Database changes
| Object | Type | RLS / policies |
|---|---|---|
| Migration `20261211000100_noesis_lineage_billing_guard.sql` | Billing guard | Applied to Rushil-dev; covered by `billing.test.ts` / `lineage.test.ts` (21/21) |
| Migration `20261211000200_noesis_lineage_scans.sql` | Hosted scan tables | Applied to Rushil-dev; `lineage-scans.test.ts` 17/17 |

Object names are in the migration files; the handoff writer did not re-read them. Storage bucket `noesis-lineage` exists (no `file_size_limit`, see open issues).

## 5. Decisions made
| Decision | Why | Alternatives rejected |
|---|---|---|
| `type:'demo'` datasources are not scannable (`datasource_type_unsupported`) | By design; a demo database must be added as type postgres | n/a |
| Shared Supabase DB is never scanned in live checks | Rule 3 | Using it as the scan target |
| Python function child process uses `-P` | `-I` failed; `-P` verified on a preview | `-I` |
| Proposed prices O1: 0 / 1,499 / 4,999 INR | Pending founder confirmation | n/a |

## 6. Deviations from spec or architecture
| Deviation | Reason | Doc updated? |
|---|---|---|
| Handoff filename uses the `-partial-<date>` form | Incomplete phase naming rule | n/a |
| M9 fps and overview→detail budgets not met in headless no-GPU Chromium | Environment limit (bare sigma control reaches only 4.7 fps); needs real-GPU check | No |

## 7. Tests and reviews
- Unit: `npx vitest run` → 168 files passed (4 skipped), 2675 tests passed (21 skipped). CLI `uv run pytest` → 418 passed, 5 deselected. lineage-mcp 36 passed, 1 skipped. vscode-lineage 53 passed. Parse function 19 passed.
- E2E: Playwright lineage-large + lineage-viewer 4/4 (M9 agent). `apps/web/playwright.config.ts` only starts web (see open issues).
- RLS / security tests: `lineage-scans.test.ts` 17/17; `lineage.test.ts` + `billing.test.ts` 21/21.
- code-reviewer: not recorded in this session.
- security-reviewer: M2 PASS (nonce CSP is a follow-up). M7 PASS after the L1 fix. M8 FAIL (M1 to M4, L1 to L7), fixed; re-review FAIL (one Medium regression: `completeImport` double-counted the slot), fixed. The final fixes were tested but NOT re-reviewed a third time. Recommend a third review of M8 before production.

## 8. Environment variables
Names only.
- Preview (project `noesis-lineage`): the M2 list, plus `NOESIS_LINEAGE_PARSE_SECRET` (random, sensitive), `NOESIS_ENCRYPTION_KEY` and `NOESIS_ACTION_SIGNING_KEY` (copied from the console's local env, sensitive).
- Local: `NOESIS_DEMO_DATABASE_URL` is empty.
- Production: none set. Needed: all preview vars, `NEXT_PUBLIC_LINEAGE_APP_URL` on all four projects, billing vars (UPI, admin email), `NOESIS_LINEAGE_PARSE_SECRET`.

## 9. Open issues and known bugs
| Issue | Severity | Location | Suggested fix |
|---|---|---|---|
| M8 final fixes not re-reviewed a third time | High (process) | `apps/lineage` hosted scans, `apps/lineage/api/lineage_parse.py` | Run security-reviewer again |
| Live scan steps not run (catalog → parse → view, 2nd active scan 409, non-member 404) | Medium | `apps/lineage/e2e-live/hosted-scan-live.mjs` (uncommitted) | Founder supplies read-only Postgres URL; run script |
| Pan/zoom 2.8 fps and overview→detail ~20 s throttled | Medium | `apps/lineage` viewer (M9) | Verify on real GPU, then optimise |
| No nonce-based CSP | Low | `apps/lineage` | Add nonce CSP |
| `apps/web/playwright.config.ts` only starts web | Low | `apps/web/playwright.config.ts` | Start lineage too |
| `createWorkspaceRoute` has no unit test | Low | `apps/lineage` | Add test |
| Node-impact direction for calls/fk edges is from→to in CLI, viewer and extension; product decision pending | Low | CLI, viewer, `tools/vscode-lineage` | Founder decision |
| Failed-result cleanup has no marker column (re-selects if > 200/day) | Low | hosted scans cleanup | Add marker column |
| `noesis-lineage` bucket has no `file_size_limit` | Low | storage bucket | Set limit |
| 409 `scan_in_progress` reused for parse-in-progress | Low | hosted scans routes | Distinct code |
| Rate-limit windows are fixed, not calendar days | Low | hosted scans | Document or change |
| MySQL/Oracle/Snowflake dialects tested on fixtures only | Low | `tools/lineage-cli` | Test on live servers |
| MCP scan tools support only mssql and postgres for live scans | Low | `tools/lineage-mcp` | Extend |
| VS Code extension not run in a real VS Code | Medium | `tools/vscode-lineage` | Manual run |
| Uncommitted helper script | Info | `apps/lineage/e2e-live/` (untracked, not committed in this handoff) | Commit or delete after the live run |

## 10. How to run
```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm check:no-hex
npx vitest run
pnpm -F lineage build && pnpm -F web build
cd tools/lineage-cli && uv run pytest && uv run mypy --strict . && uv run ruff check .
# live hosted-scan check (needs a read-only Postgres URL and preview session)
node apps/lineage/e2e-live/hosted-scan-live.mjs
```

## 11. Start here (next session)
1. Read `CLAUDE.md`, this file, then `docs/specs/lineage-platform.md`. Branch `feat/lineage-platform` @ `4ae1670` (plus the handoff commit); do not merge to main yet.
2. First task: get a read-only Postgres URL from the founder, run `apps/lineage/e2e-live/hosted-scan-live.mjs` to complete the live check, and re-run security-reviewer on M8.
3. Founder-only steps, in order:
   1. Provide a read-only Postgres URL (above).
   2. Set production env for `noesis-lineage` (section 8).
   3. Shared prod auth pepper: the current prod pepper is unknown; setting a new shared one logs everyone out once, so ask first.
   4. Add domain `lineage.usenoesis.dev` to the project and a CNAME at the external DNS (dns-parking.com nameservers).
   5. Do not merge to main before the domain resolves, because `apps/web` 308-redirects `/lineage` to it.
   6. Confirm final prices (O1) before `/pricing` goes public.
   7. Vercel Pro before charging (Hobby is non-commercial).
   8. Release CLI: bump to 0.2.0, tag `lineage-v0.2.0`, approve the testpypi/pypi environments; then tag `lineage-mcp-v0.2.0` (pending publisher already registered).
   9. VS Code Marketplace: publisher `noesis`, `VSCE_PAT`, environment `vscode-marketplace`; see `tools/vscode-lineage/PUBLISHING.md`; tag `vscode-lineage-v<version>`.
   10. Production deploys come from usenoesis/Noesis main (remote `noesis-org`).
4. Watch out for: demo datasources are not scannable (add as type postgres); never scan the shared Supabase DB; child process in the parse function needs `-P`.

## Update (same day, after the handoff commit)

Verified facts; commits on feat/lineage-platform after 161e0fe:

| Commit | What |
|---|---|
| 2ea0e37 | Hosted scans could never reach `ready` (claim timestamp µs vs JS Date ms); claim truncated to ms, verified on the dev DB; cron batch fixes |
| cb09d52 | CLI version 0.2.0 (tag `lineage-v0.2.0` held until lineage.usenoesis.dev serves production) |
| e1c7065 | Viewer: worker crash recovery, per-cluster refine, real byte counts, LRU layout cache; standalone viewer rebuilt (sha256 cf6659a9…) |
| 5a57221 | Postgres connector reads cursor rows as arrays (duplicate column names collapsed: every hosted FK/view dependency was a self-reference); Snowflake reads all result partitions; catalog 35 s / parse 40 s budgets; 90 s takeover of stuck `reading` scans; 256 KiB JSON body cap |
| d9384fc | Snowflake requests pinned to the checked address, no redirects, handle validation, 1,000-partition ceiling, 202 = query_failed |
| 3608ce2 | Pinned fetch works on Node 20+ (lookup `{all:true}`), gzip/deflate with 32 MiB output cap, real-socket test |
| c6a6e6b | Explicit connect timeout, no socket pooling, 10 s deadlines on Snowflake connection-test calls |

Reviews closed: third M8 security check (FAIL → fixed in 2ea0e37); code review (REQUEST CHANGES; findings 1, 2, 4–7, 9–13 fixed; 3 = live scan still pending; 8 = partially: real-socket and row-shape tests added); query-engine security review FAIL → d9384fc FAIL (Node 20 lookup) → 3608ce2 **PASS**, info notes applied in c6a6e6b.

Gates at c6a6e6b: full `npx vitest run` 2,707 passed / 21 skipped (at 3608ce2); query-engine + lineage-server + datasource routes 1,113 passed; query-engine typecheck and lint clean.

Domain: `lineage.usenoesis.dev` added to project noesis-lineage (unverified). Founder adds in Hostinger DNS: TXT `_vercel` = `vc-domain-verify=lineage.usenoesis.dev,3c326e7bfa05267f2ebd`, CNAME `lineage` → `51d32cd372eaba0e.vercel-dns-017.com`.

Still open: live catalog → parse → view run (needs a read-only Postgres URL; read-only preferred, admin logins accepted through the existing write_access_accepted flow), shared prod auth pepper decision, prod env, final prices, Vercel Pro, releases.
