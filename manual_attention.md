# Manual attention

Items that need a person: decisions, credentials, external accounts, or checks that couldn't be run from the dev machine. Add new items under a dated heading; tick them off when done.

## 2026-12-10: MCP servers and Claude skills (Lineage, Embed) on `uat_v1`

Spec: `docs/specs/mcp-and-skills.md`. Code: `tools/lineage-mcp`, `packages/embed-mcp`, `tools/claude-skills/`.

### Before merging `uat_v1` to `main`
- [ ] **Commit `tools/lineage-mcp/uv.lock`.** `uv` isn't installed on the dev machine, so no lockfile exists. Run `cd tools/lineage-mcp && uv lock`, commit, then in `.github/workflows/ci.yml` (job `lineage-mcp`) switch `uv sync` to `uv sync --frozen` and add `cache-dependency-glob: tools/lineage-mcp/uv.lock`.
- [ ] **Watch the first CI run of the new jobs** (`lineage-mcp`, and the `noesis-embed` script tests in `checks`). They passed locally but have never run on GitHub Actions. The symlink sandbox test only runs there (it's skipped on Windows).
- [x] **Repo-wide lint fails on errors that are already on `main`** (fixed on `feat/site-core-and-lab`, 2026-12-10: duplicate `style` removed; case-study list reads `?id=` with `useSyncExternalStore`; `pnpm lint` clean in main-site, atlas and web) (not from this work; the files are identical to `origin/main`):
  - `apps/main-site/components/blocks.tsx:95`: `react/jsx-no-duplicate-props`
  - `apps/{main-site,atlas,web}/components/case-study-list.tsx:102`: setState called synchronously in an effect (`react-hooks/set-state-in-effect`)
  `/gate` can't pass until these are fixed.
- [x] **Repo-wide typecheck and tests also fail on code that's already on `main`** (fixed on `feat/site-core-and-lab`, 2026-12-10: header test now matches rules by path and covers the noindex rules; contact e2e counts contact methods, not the Gravatar profile; ELK layout and embed rate-limit PoC tests given timeouts for full-suite load; `pnpm install` links `embed-mcp`. Full unit suite 2,273 passed / 0 failed on three consecutive runs; main-site e2e 132/132) (run 2026-12-10 on `chore/mcp-skills-hardening`; `apps/` is identical to `origin/main`):
  - `pnpm typecheck`: 15/16 packages pass. `main-site` fails with `components/blocks.tsx(95,7): TS17001 JSX elements cannot have multiple attributes with the same name` (the same bug as the lint error above). Fixed on `feat/site-core-and-lab`.
  - `pnpm test`: 133 files / 2,269 tests pass, 4 files / 20 tests skipped, **1 failed**: `apps/web/next-config.test.ts > next.config headers > applies baseline headers globally and forbids framing on /app only`. `apps/web/next.config.ts` was last changed in `b2ad3f4` (SEO work); the test expectations need updating, or the header change needs fixing.
  - All MCP/skill packages pass: `@noesis/embed-mcp` typecheck, lint and 19 tests.
- [ ] **qa-engineer gate step not run.** The spec §6 test plan is covered by the tests written here: lineage-mcp 30 passed + 1 skipped, embed-mcp 19, skill scripts 4 + 3. Run `/gate` to have qa-engineer extend them if you want that step on record.
- [ ] **Re-run security-reviewer after the fixes.** Its first pass failed on two blockers in `lineage-mcp`: model-chosen scan host, and UNC paths reaching the network. Both are fixed in `2134df6`, along with the should-fix items, and the embed nits in `0454cd0`. A second review pass hasn't been done.
- [ ] **Write the phase handoff** (`/handoff mcp-skills`) and add it to `docs/handoffs/INDEX.md`.

### Verification that needs real systems or accounts
- [ ] Mint a token with `embed_mcp`/`mint-token.mjs` against `app.usenoesis.dev`, using a **test workspace** API key.
- [ ] Run `lineage_scan` against a real SQL Server and a real PostgreSQL database (env-only config: `NOESIS_LINEAGE_SCAN_*`).
- [ ] Install `lineage-mcp` with `uvx --from "git+https://github.com/Rushilsalian/Noesis#subdirectory=tools/lineage-mcp" noesis-lineage-mcp`. Confirm the `../lineage-cli` path source resolves from a git checkout.
- [ ] Load both skills in Claude Code (`cp -r tools/claude-skills/* ~/.claude/skills/`) and run one real task each.

### Decisions
- [ ] **Reserve the `noesis-lineage` name on PyPI** (dependency confusion). `lineage-mcp` depends on `noesis-lineage>=0.1.0rc1`. Until the name is ours, a published `noesis-lineage-mcp` wheel could resolve a squatted package. Alternative: pin a git URL with a commit hash.
- [ ] Publish `@noesis/embed-mcp` to npm? It is `private: true` for now.
- [ ] `mcp` (Python) is pinned `<2`; 2.x exists. Decide when to test and move to it.
- [ ] Residual, accepted for a local tool: a symlink that already exists inside `NOESIS_LINEAGE_ROOT` and points to a UNC path would be followed by `resolve()` before the inside-root check refuses it.

## 2026-12-10: SEO report for www.usenoesis.dev (SEOmator 91, Seobility 86%), verified against the live site

Checked with `curl` against production on 2026-12-10. **Confirmed** = reproduced; **Not accurate** = the live site disagrees; **Not checked** = needs the external tool or an account.

| Report item | Verdict | Evidence / action |
|---|---|---|
| Canonical and og:url point to non-www | **Confirmed, high priority** | `<link rel="canonical" href="https://usenoesis.dev">`, `og:url`, the Organization schema `url`, `sitemap.xml` `<loc>`s and the `robots.txt` `Sitemap:` line all use the apex, and the apex **308-redirects to www**. Code default is already `https://www.usenoesis.dev` (`apps/main-site/lib/site-config.ts`), so production must have `NEXT_PUBLIC_SITE_URL=https://usenoesis.dev` set. **Action:** set it to `https://www.usenoesis.dev` in the `noesis-site` Vercel project (or remove it) and redeploy. |
| `/llms.txt` missing | **Confirmed live, but the route exists on `main`** | Live `https://www.usenoesis.dev/llms.txt` → 404, yet `apps/main-site/app/llms.txt/route.ts` is on `origin/main` (commit `b2ad3f4`). **Action:** check the latest `noesis-site` production deploy (it looks stale or failed) and redeploy. |
| 2 `<title>` elements | **Not accurate** | One is the document `<title>`. The other is an SVG accessibility `<title id="hero-graph-title">` inside the hero graph, which is valid HTML. No action. |
| No Gzip/Brotli compression | **Not accurate** | A GET with `Accept-Encoding: br, gzip` returns `Content-Encoding: br`. The tool probably sent no `Accept-Encoding`. No action. |
| Render-blocking `0c0hxoamwjsbw.js` | **Not accurate in practice** | It's `<script noModule>`, the legacy polyfill. Modern browsers skip it. All other head scripts are `async`. No action. |
| HTML 252 KB, inline JS ~153 KB, 956 DOM elements, text ratio 3% | **Confirmed** | 258,506 bytes uncompressed; 157,424 bytes of inline script (mostly the RSC payload); ~1,005 elements; 3.1% text. **Action (optional):** trim the RSC payload (smaller client components, move static data to server-only), lazy-load below-the-fold sections. |
| Title 24 chars, H1 15 chars | **Confirmed** | `Noesis — Clarity, built.` / `Clarity, built.`. **Action:** lengthen the title, e.g. "Noesis: data lineage, embedded dashboards and geo data", and keep the H1 as brand or add a descriptive subline. |
| Headings 1 H1 / 6 H2 / 21 H3, `lang="en"` | **Confirmed** | Matches. |
| Organization schema has no `logo` | **Confirmed** | `ld+json` Organization has no `logo`. **Action:** add `logo` (absolute URL to a square PNG/SVG). |
| 1 of 4 `<figure>` has no `<figcaption>` | **Confirmed** | 4 figures, 3 figcaptions. **Action:** add the missing caption. |
| HSTS, X-Frame-Options, Permissions-Policy, CSP | **Confirmed, with a caveat** | All present. The CSP is only `frame-ancestors 'self'` (clickjacking protection, no script/style policy), so "ironclad CSP" overstates it. **Action (optional):** add a nonce-based script CSP. |
| No `alt-svc` / HTTP/3 header | **Confirmed, no action** | Not sent by Vercel on this response. Not an SEO factor. |
| Lighthouse 98–100, CWV (FCP 0.3 s, LCP 0.8 s, CLS 0.001) | Not checked | Needs a Lighthouse run. Consistent with the cached (`X-Vercel-Cache: HIT`) static page. |
| Backlinks (1 referring domain), E-E-A-T signals, reading grade 14.9, link density 24%, 14 small mobile fonts, ~266 KiB image savings | Not checked | Needs the external tools or Search Console. Backlinks and trust signals (customer logos, dates, address) are content and marketing work. |

## 2026-12-10: Drop Patchwire tables from the shared database

**Done on Rushil-dev, 2026-12-10.** Repaired 20261207000001..06 to reverted, ran only `20261210000100` (in one transaction), then repaired it to applied. Removed 16 tables, 16 functions, cron job `noesis_patchwire_spec_watch_cron` and pgmq queue `noesis_patchwire_jobs`; nothing outside Patchwire referenced them. Regenerated types list the same `noesis_*` objects as `packages/db/src/types.ts`. Owner confirmed the Patchwire app is stopped and no backup was needed. Security review: PASS (should-fixes applied).

- [x] **Run `supabase db push --remote --include-all` on Rushil-dev** (run by the owner 2026-12-10; all 4 applied, local and remote history now match). Checked 2026-12-10:
  - Dry run lists exactly `20261207000100_noesis_waitlist`, `..200_noesis_custom_auth`, `..300_noesis_upi_payments`, `..400_noesis_app_set_option`.
  - Their objects already exist on Rushil-dev (`noesis_waitlist`, `noesis_auth_codes`, `noesis_sessions`, `noesis_payment_requests`, `noesis_admin_actions`, role `noesis_app`, the new policies): they were applied outside the CLI and never recorded.
  - Every statement is re-runnable (`if not exists`, `on conflict do nothing`, `drop ... if exists` before re-adding constraints, `create or replace` for functions no later migration redefines), so the push restates the repo's definitions and records history. Alternative with no SQL re-run: `supabase migration repair --remote --status applied 20261207000100 20261207000200 20261207000300 20261207000400`.
  - The CLI labels Rushil-dev *production*: confirm it's the database you mean.

Migration: `supabase/migrations/20261210000100_noesis_drop_patchwire.sql`. It removes every `noesis_patchwire_*` table and function (16 + 16 in the last generated types) plus Patchwire cron jobs and pgmq queues. Those objects came from remote migrations `20261207000001..06` applied by a separate Patchwire app; they were never in this repo. **Irreversible.**

- [x] **Check nothing still uses them.** The local `D:\Rushil\patchwire` repo has no code, so the app that created these tables lives elsewhere. Stop it first, or it will error (or recreate the tables).
- [x] **Back up any Patchwire data you want** (row counts couldn't be checked: local env files only hold placeholder Supabase URLs).
- [x] **Security-reviewer pass** on the migration (mandatory for migrations per CLAUDE.md).
- [x] **Run, in this order, on each database that has the tables** (dev `Rushil-dev`, and production if it has them):
  ```bash
  supabase migration repair --status reverted 20261207000001 20261207000002 20261207000003 20261207000004 20261207000005 20261207000006
  supabase db push
  ```
  The migration rolls back on its own if anything outside Patchwire depends on these objects (no `CASCADE`), and fails if any `noesis_patchwire_*` object is left afterwards.
- [x] **Regenerate types** after the push (`supabase gen types typescript ... > packages/db/src/types.ts`) and confirm the diff is empty: the Patchwire entries were already removed by hand.
- [ ] Check Dashboard → Auth → Hooks and Database Webhooks: none may point at a `noesis_patchwire_*` function (Postgres doesn't track that link, so the drop wouldn't stop).
- [ ] Not reachable from SQL, remove by hand if they exist: a `spec-watch` Edge Function, any `noesis-patchwire*` storage bucket, Vault secrets used by Patchwire, and any cron job that calls `spec-watch` via `net.http_post` without "patchwire" in its name or command.
- Note: `20261207000200_noesis_custom_auth.sql` still mentions `noesis_patchwire_*` in an exclusion clause. It's an applied migration, so it stays as is; after the drop the clause matches nothing.

