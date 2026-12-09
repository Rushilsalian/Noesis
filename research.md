# Noesis: Growth, Mumbai Go-to-Market and Funding Research

**Written:** 2026-12-10 · **Branch at time of writing:** `uat_v1` @ `12a2604`
**Purpose:** A founder-level review, written while testing and fine-tuning is under way, covering three questions:
1. What should we add to the product to support growth?
2. How do we start in Mumbai and win developers and tech companies?
3. How do we raise money, and from whom?

The document also argues against itself. Two critics question what we have built and why:
- **Critic 1, "The MD":** managing director or senior engineering manager at a mid-to-large tech company or BFSI firm in Mumbai. This person is the buyer we need. They care about risk, procurement and whether we will still exist in two years.
- **Critic 2, "The Partner":** a Y Combinator group partner or seed investor (Peak XV Surge, Antler, 100X.VC). They care about focus, growth rate, market size and the founders.

> **How to read the evidence.** Facts about Noesis come from this repo (handoffs, specs, `packages/shared/src/billing.ts`, `manual_attention.md`, git history). Facts about the market come from web searches run on 2026-12-10; sources are listed in §12. Many market figures come from vendor blogs or trade press, so they are marked *reported* and should be checked before going into a pitch deck. Anything I could not verify is marked **[verify]**.

---

## Table of contents

0. [Start here: understand what we built](#0-start-here-understand-what-we-built) (summary, flow, setup, run checks, questions)
1. [Where we really are (inventory, not marketing)](#1-where-we-really-are)
2. [Critic 1: the MD interrogates us](#2-critic-1-the-md)
3. [Critic 2: the Partner interrogates us](#3-critic-2-the-partner)
4. [Case studies: founders and companies close to us](#4-case-studies)
5. [The founder's answer: what we focus on](#5-the-founders-answer-focus)
6. [What to add to the product](#6-what-to-add-to-the-product)
7. [Mumbai go-to-market playbook](#7-mumbai-go-to-market-playbook)
8. [Funding strategy](#8-funding-strategy)
9. [Recent business models worth borrowing](#9-recent-business-models-worth-borrowing)
10. [Metrics, milestones and kill criteria](#10-metrics-milestones-and-kill-criteria)
11. [Open questions only the founders can answer](#11-open-questions-for-the-founders)
12. [Sources](#12-sources)

---

## 0. Start here: understand what we built

Most of this codebase was written with Claude Code, so the founders know roughly a quarter of it first-hand. **That is a business risk, not only a technical one.** An investor or a bank's MD will ask "how does tenant isolation work?" or "what happens if your database password leaks?", and a founder who has to say "Claude wrote that part" loses the room. This section is the shortest path from 25% to "we can explain and run every part ourselves".

Work through it in order: summary (0.1), flow (0.2), setup (0.3), run checks (0.4), then answer the questions (0.5) without looking. Any question you can't answer is the next thing to read.

### 0.1 Summary in plain language

**What Noesis is.** One code repository (a "monorepo") with three websites, a Python command-line tool, a few shared libraries and one shared database. Seven products are listed on the website, but only three have working code.

**The three working products:**

| Product | In one sentence | Who runs the code | Where the data lives |
|---|---|---|---|
| **Lineage** | A command-line tool that reads a SQL Server or Postgres database's structure and draws a map of which tables, procedures and columns depend on which. | The **customer**, on their own laptop (`noesis-lineage scan`). | On the customer's laptop as `lineage.json`/`lineage.html`. It only reaches our servers if they run `share`. |
| **Embed** | A service that lets a SaaS company put dashboards inside its own app, where each of *their* customers sees only their own rows. | **Us**, as Next.js API routes on Vercel (`app.usenoesis.dev`). | In the SaaS company's own database. We connect to it read-only, run limited queries and cache the results. |
| **Atlas** | A map website of Mumbai and Bengaluru micro-markets with OpenStreetMap development activity and the government house price index. | **Us**, on Vercel (`atlas.usenoesis.dev`). | In our Supabase database, loaded from OSM and data.gov.in. |

**The shared pieces underneath:**
- **Sign-in (`packages/auth`):** no passwords and no Supabase Auth. You enter your email, get a 6-digit code (sent by our SMTP mailer, `packages/mail`), and receive a session cookie that works on all three sites (`.usenoesis.dev`).
- **Database (Supabase Postgres):** one database that is **shared with other projects**, so every object we create starts with `noesis_`. There are 29 migration files in `supabase/migrations/`. Row-level security (RLS) means that even if our code has a bug, Postgres itself refuses to show a user another workspace's rows.
- **Billing:** no card payments. The customer scans a UPI QR code, pays, and submits the UTR number. An admin approves it by email link, and the plan switches on.
- **Hosting:** Vercel for all three sites (no servers of our own, no Docker). Scheduled jobs are Vercel Cron.
- **AI features:** AI dashboard creation (needs an AI provider key: OpenRouter, Ollama, OpenAI or Anthropic), plus two **MCP servers** (`tools/lineage-mcp`, `packages/embed-mcp`) and Claude skills that let AI agents use Lineage and Embed.

**The three websites:**

| Folder | Live URL | Local URL | What it is |
|---|---|---|---|
| `apps/main-site` | www.usenoesis.dev | localhost:3002 | Marketing site: product pages, pricing, case studies, waitlist |
| `apps/web` | app.usenoesis.dev | localhost:3000 | The console: sign-in, workspaces, Embed builder, Lineage viewer, billing, admin, docs |
| `apps/atlas` | atlas.usenoesis.dev | localhost:3001 | Atlas map |

### 0.2 How it flows

**Big picture: what talks to what**

```
                         ┌──────────────── Vercel ─────────────────┐
 Browser ──HTTPS──────►  │ main-site      web (console+API)  atlas │
   (cookie only, no      │     │               │              │    │
    database keys)       │     └──── server-side code only ───┘    │
                         └───────────────┬─────────────────────────┘
                                         │ pg / Supabase service client
                                         ▼
                         Supabase Postgres + PostGIS + Storage (noesis_* only)
                                         ▲
 Customer's DB ◄── read-only, timeout, ──┘ (Embed query engine connects OUT to it)
                   row cap, SSRF guard
 Customer laptop: noesis-lineage CLI ──(only on `share`)──► app.usenoesis.dev
 SMTP server ◄── sign-in codes, payment approvals, alerts, scheduled reports
```

The rule to remember: **the browser never talks to the database.** Every read or write goes through our server code, which checks the session first.

**Flow 1: signing in**
1. The user enters an email on `/sign-in`.
2. The server creates a 6-digit code, stores only its hash in `noesis_auth_codes`, and emails the code.
3. The user enters the code. The server checks the hash, creates a row in `noesis_sessions`, and sets an `HttpOnly` cookie on `.usenoesis.dev`.
4. On every later request, the server reads the cookie, looks up the session, and runs user queries through `withUserRls(userId, …)`. That function switches to the restricted `noesis_app` database role and tells Postgres who the user is, so RLS policies apply.

**Flow 2: Lineage**
```
customer runs: noesis-lineage scan  (SQL Server via ODBC, or --dialect postgres)
  → reads catalog views (read-only)
  → parses each procedure/view with sqlglot
  → builds graph: nodes (table/view/proc/function) + edges (reads/writes/calls/fk) + column edges
  → writes lineage.json
noesis-lineage render  → lineage.html (works offline; its CSP blocks all network calls)
noesis-lineage impact  → "if I change this column, what breaks?"
noesis-lineage login + share  → uploads to bucket noesis-lineage + row in noesis_lineage_reports
                                → viewable at app.usenoesis.dev/lineage/s/…
```

**Flow 3: Embed (the most security-sensitive part)**
1. **Setup in the console:** the SaaS company adds a datasource (database connection). The password is encrypted with `NOESIS_ENCRYPTION_KEY` before it's stored, and the connection test **rejects users that can write**. They then define a dataset (table, measures, dimensions and, required, a **tenant column** such as `customer_id`), build a dashboard and publish it.
2. **At runtime:** the SaaS company's *backend* calls `POST /api/v1/embed-tokens` with its secret API key and says "this viewer is tenant 42". We return a signed token valid for 15 minutes or less.
3. Their *frontend* renders `<NoesisDashboard token=…>` (the `noesis-embed` npm package).
4. The widget calls `/api/v1/embed/query`. Our server verifies the token, builds the SQL with Kysely (values always bound, never pasted into strings), **adds `WHERE tenant_column = 42` from the token itself**, checks the cache, runs the query with a timeout and a 5,000-row cap, and logs it with the tenant value hashed.

The point to be able to explain to anyone: *the browser can never choose the tenant*. The tenant comes only from a token signed by our server, requested by the customer's server.

**Flow 4: Atlas**
- A daily Vercel Cron (01:15 UTC) calls `/api/cron/atlas/osm`, which fetches recent OpenStreetMap changes for MMR and assigns them to micro-markets.
- Boundaries and the house price index are loaded by local scripts (`pnpm atlas:load-boundaries`, `pnpm atlas:load-hpi`).
- **Every source must be marked `approved` in `noesis_atlas_sources`, with its licence recorded.** A database trigger blocks inserts from anything else. MahaRERA is marked `blocked`.
- Access needs a workspace on the `atlas` or `all` plan. Today that's granted by a command (`pnpm atlas:grant`); there's no UI for it.

**Flow 5: billing**
User picks a plan → the server creates a `noesis_payment_requests` row and shows a UPI QR → the user pays and enters the UTR, optionally uploading a screenshot (stored in the `noesis-payment-proofs` bucket) → the admin gets an email with single-use Approve/Reject links → approval creates or extends `noesis_subscriptions` → daily cron handles expiry, a 3-day grace period, and renewal reminders.

**Scheduled jobs (Vercel Cron)**

| Time (UTC) | Route | Does |
|---|---|---|
| 01:15 | `/api/cron/atlas/osm` | Atlas OSM ingest |
| 03:00 | `/api/cron/lineage-cleanup` | Removes expired lineage shares |
| 03:30 | `/api/cron/embed-housekeeping` | Clears expired query cache, rolls up query logs |
| 04:00 | `/api/cron/billing-housekeeping` | Expires unpaid requests, moves subscriptions to grace or expired, sends reminders |

Scheduled reports and Atlas alerts also run on cron and send email only when SMTP is configured.

**Where to read more:** `TechnicalArchitecture.md` §4 (Lineage), §5 (Embed), §6 (Atlas), §7 (all tables and who can read them).

### 0.3 Setup from zero (Windows)

Rules first: **no Docker**, and **no local Supabase**. Everyone develops against the shared remote dev project.

**1. Install tools**

| Tool | Version | Check |
|---|---|---|
| Node.js | 24 or later | `node -v` |
| pnpm | 10.x (repo pins 10.34.9) | `pnpm -v` (or `corepack enable`) |
| Python | 3.12 | `python --version` |
| uv | latest | `uv --version` (**not installed on the dev machine yet**, per `manual_attention.md`) |
| Supabase CLI | installed by `pnpm install` as a dev dependency | `pnpm exec supabase --version` |
| Vercel CLI | latest | `vercel --version` |
| ODBC Driver 18 for SQL Server | for Lineage scans against SQL Server | Windows "ODBC Data Sources" |
| Git, GitHub CLI | | `git --version`, `gh --version` |

**2. Get the code and install packages**
```bash
git clone <repo-url> Noesis && cd Noesis
pnpm install
```

**3. Create the env files** (never commit them; they're git-ignored)

Copy each example and fill in values from the Vercel project settings or the team password manager:

| Copy | To | Needed for |
|---|---|---|
| `.env.example` | `.env.local` | Tests, RLS tests, scripts, Playwright |
| `apps/web/.env.example` | `apps/web/.env.local` | Console, Embed, Lineage viewer, billing |
| `apps/atlas/.env.example` | `apps/atlas/.env.local` | Atlas |
| `apps/main-site/.env.example` | `apps/main-site/.env.local` | Marketing site |

What the main groups of variables do:
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NOESIS_DATABASE_URL`: the database. **The secret key bypasses RLS, so treat it like a root password.**
- `NOESIS_AUTH_PEPPER`, `NOESIS_COOKIE_DOMAIN` (`localhost` locally): sign-in.
- `NOESIS_SMTP_*`: sending sign-in codes. Without SMTP, nobody can sign in.
- `NOESIS_ENCRYPTION_KEY`, `NOESIS_EMBED_SIGNING_KEY`, `NOESIS_TENANT_HASH_SECRET`: Embed security. **Losing the encryption key means every stored customer database password becomes unreadable.** Rotating needs the `_PREVIOUS` variables.
- `NOESIS_UPI_VPA`, `NOESIS_UPI_PAYEE_NAME`, `NOESIS_ACTION_SIGNING_KEY`, `NOESIS_ADMIN_EMAIL`: billing and the approval emails.
- `CRON_SECRET`, `REPORTS_CRON_SECRET`: protect cron routes from outsiders.
- `OPENROUTER_API_KEY` / `OLLAMA_BASE_URL` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` + `NOESIS_AI_PROVIDER`: optional AI dashboards.
- `NOESIS_ALLOW_PRIVATE_DATASOURCES=1`: **local only**, lets Embed connect to a database on your own machine.

**4. Run the apps**
```bash
pnpm dev                 # all three apps
pnpm -F web dev          # console   → http://localhost:3000
pnpm -F atlas dev        # atlas     → http://localhost:3001
pnpm -F main-site dev    # marketing → http://localhost:3002
```
To make yourself a platform admin (needed to approve payments locally): `pnpm auth:bootstrap-admin` (read `scripts/set-platform-admin.mjs` first).

**5. Run the Lineage CLI**
```bash
cd tools/lineage-cli
uv sync
uv run noesis-lineage --help
uv run noesis-lineage scan --help     # connection options for SQL Server or --dialect postgres
uv run noesis-lineage render --help
```

**6. Database work (only when changing schema)**
```bash
supabase link --project-ref <dev-ref>
supabase migration new noesis_<change>     # write SQL; noesis_ prefix; enable RLS
pnpm check:migrations                      # confirms the prefix rule
supabase db push                           # only after review
pnpm db:types                              # regenerate packages/db/src/types.ts
```
Never run `supabase start`, `supabase db reset` or `supabase db diff` locally. They need Docker.

### 0.4 Run checks

Run these yourself, in this order, and write the results down. Doing this by hand once is the quickest way to learn what each part of the system is supposed to do.

**A. Automated checks (repo root)**

| Command | What it proves | Status known on 2026-12-10 |
|---|---|---|
| `pnpm lint` | Code-style and React rule violations | **Fails** on `main`: duplicate prop in `apps/main-site/components/blocks.tsx:95`, setState-in-effect in three `case-study-list.tsx` files |
| `pnpm typecheck` | TypeScript compiles in all 16 packages | **15/16 pass**; `main-site` fails on the same `blocks.tsx:95` bug |
| `pnpm test` | About 2,270 unit tests (Vitest) | **1 failure**: `apps/web/next-config.test.ts` (security headers test vs. a later SEO change) |
| `pnpm test:scripts` | Repo guard scripts work | Not recorded |
| `pnpm check:migrations` | Every DB object is `noesis_`-prefixed | Not recorded |
| `pnpm check:string-sql` | No SQL built by string concatenation | Clean (Phase 6.3 handoff) |
| `pnpm check:no-hex` | No hard-coded colours outside the design tokens | Not recorded |
| `pnpm build` | All apps build for production | Passed locally (Phase 5.1 handoff) |
| `pnpm test:rls` | **Database security**: RLS policies on the dev project really block cross-workspace reads | 51/52 at Phase 6.7 (one known skip/failure; find out which) |
| `pnpm test:e2e` | Console browser tests (Playwright) | Passed locally at Phase 5 |
| `pnpm test:e2e:site` | Marketing-site browser tests | 111 passed at Phase 5.1 |
| `cd tools/lineage-cli && uv run pytest && uv run ruff check . && uv run mypy --strict src` | Lineage CLI | 225 passed at Phase 6.5 |
| `cd tools/lineage-mcp && uv run pytest` | Lineage MCP server | 30 passed, 1 skipped |
| `pnpm -F @noesis/embed-mcp test` | Embed MCP server | 19 passed |

The one-line version is `pnpm lint && pnpm typecheck && pnpm test`, or `/gate` in Claude Code, which also runs the reviewer agents. **`/gate` can't pass until the three known failures above are fixed.**

**B. Manual smoke test (about one hour, local)**

Tick each one off. If a step fails, it's either a bug or a gap in your understanding, and both are worth knowing about.

1. [ ] Open localhost:3000, sign in with your email, receive the 6-digit code, land in the console.
2. [ ] Create a workspace. Invite the co-founder as a member. Confirm they can't see a second workspace they're not part of.
3. [ ] Add the **demo datasource**. Create a dataset with a tenant column. Build a two-chart dashboard and publish it.
4. [ ] Create an API key. Mint an embed token for tenant A (see `examples/nextjs-host` and `tools/claude-skills/noesis-embed/scripts/mint-token.mjs`). Render the dashboard in the example host app.
5. [ ] **Tenant test:** mint a token for tenant B and confirm the numbers change. Try to edit the token in the browser and confirm the server rejects it.
6. [ ] Try to add a datasource with a user that has **write** permission and confirm it's rejected.
7. [ ] Try AI dashboard creation (needs an AI key; without one you should get `503 ai_unconfigured`).
8. [ ] Start a Starter plan purchase. See the UPI QR, enter a fake UTR, get the admin email, approve it, and see the plan become active.
9. [ ] Lineage: scan a test SQL Server or Postgres database, run `render`, open the HTML with Wi-Fi off. Then `login` and `share`, and open the share link at `/lineage/s/…`.
10. [ ] Run `noesis-lineage impact` on one column and check the answer by reading the stored procedure yourself.
11. [ ] Atlas: grant your workspace the Atlas plan (`pnpm atlas:grant --workspace <id> --plan atlas --operator <name>`), open localhost:3001/map, compare two micro-markets, export a PNG, and check that the source and as-of date are on it.
12. [ ] Sign out on the console and confirm Atlas signs you out too (shared cookie).

**C. Production checks (2 minutes, any time)**
```bash
curl -sI https://www.usenoesis.dev | head -5                 # 200, Content-Encoding when asked
curl -s  https://www.usenoesis.dev | grep -o '<link rel="canonical"[^>]*>'   # should be www (currently apex: bug)
curl -sI https://www.usenoesis.dev/llms.txt | head -1        # should be 200 (currently 404: stale deploy)
curl -sI https://app.usenoesis.dev/sign-in | head -1
curl -sI https://atlas.usenoesis.dev | head -1
```

**D. Open items to close before merging `uat_v1` to `main`** (full list in `manual_attention.md`): commit `tools/lineage-mcp/uv.lock`, watch the first CI run of the new jobs, fix the lint/typecheck/test failures, re-run the security review of `lineage-mcp`, and write the `mcp-skills` handoff.

### 0.5 Questions to test our understanding

Answer these **without Claude and without looking**, then check against the file named. Each founder should be able to answer every question in parts A–C. Part D is what customers and investors will ask.

**A. Architecture (where to check: `TechnicalArchitecture.md`, `CLAUDE.md`)**
1. Why is every database object prefixed `noesis_`, and what breaks if someone forgets?
2. What is the `noesis_app` role, and what does `withUserRls` do in two sentences?
3. When is the service-role key allowed, and why is it dangerous?
4. Why is there no browser Supabase client? What would an attacker get if there were one?
5. What runs on our servers, and what runs on the customer's machine?
6. Why no Docker, and what does that mean for how we test database changes?
7. What does each of the four cron jobs do, and what happens if one stops running for a week?

**B. Security (where to check: `TechnicalArchitecture.md` §5 and §9, `packages/query-engine`)**
8. Walk through an embed query from token to SQL. Where exactly is the tenant filter added, and why can't the browser change it?
9. What stops a customer from connecting Embed to a database user that can delete data?
10. What is the SSRF guard, and what attack does it stop?
11. How are customer database passwords stored? What happens if `NOESIS_ENCRYPTION_KEY` leaks, and what if it's lost?
12. How long does an embed token live, and how do we rotate the signing key without breaking live dashboards?
13. What does Lineage upload, and when? What does `--include-sql` change?
14. Why do we hash tenant values in logs instead of storing them?

**C. Operations (where to check: handoffs, `manual_attention.md`, Vercel dashboard)**
15. Which Vercel project serves which domain, and which env vars must match across all three?
16. How do we approve a payment today, and who gets the email?
17. How do we give a customer Atlas access? (There's no UI.)
18. If sign-in emails stop arriving, what's the first thing to check?
19. How do we roll back a bad production deploy? How do we roll back a bad migration? (These are different.)
20. Where do we see errors in production? Is Sentry actually configured on all three projects?
21. Who has the Supabase, Vercel, domain, PyPI, npm and SMTP accounts? If one founder disappeared tomorrow, could the other still deploy?

**D. What customers and investors will ask**
22. "Can I run Lineage on a database with 5,000 procedures? How long does it take, and what fails?"
23. "Which T-SQL features does Lineage not understand?" (Dynamic SQL is flagged `partial`; what else?)
24. "Do you store any of our data?" Give one honest answer for Lineage, one for Embed, one for Atlas.
25. "What happens to our dashboards if Noesis shuts down?"
26. "How is Embed different from Metabase embedding?"
27. "Where does Atlas data come from, and why should a lender trust it?"
28. "What does it cost us to run one more customer?" (Vercel functions, Supabase, SMTP, AI tokens.)

**E. Questions to ask Claude Code next**, one at a time, to close gaps (ask it to point at files and line numbers, not just explain):
- "Show me the exact lines where the tenant filter is injected, and the test that proves it can't be bypassed."
- "List every place the service-role client is used and why each one needs it."
- "Which RLS test is failing or skipped, and why?"
- "What would break if `NOESIS_ENCRYPTION_KEY` were rotated today? Walk me through the rotation."
- "Draw the sign-in flow with the tables touched at each step."
- "Which features in the website copy have no code behind them?"

**F. Suggested learning plan (one week, both founders)**

| Day | Read | Do |
|---|---|---|
| 1 | `CLAUDE.md`, `purpose.md`, this §0 | Setup (§0.3), run `pnpm dev` |
| 2 | `TechnicalArchitecture.md` §4, `tools/lineage-cli/README.md` | Scan a real database; answer questions 13, 22, 23 |
| 3 | `TechnicalArchitecture.md` §5, `docs/specs/embed-core.md` | Smoke tests B3–B7; answer questions 8–12 |
| 4 | `TechnicalArchitecture.md` §6–7, `docs/specs/custom-auth-upi.md` | Smoke tests B8, B11, B12; answer questions 1–4, 16–17 |
| 5 | `docs/handoffs/INDEX.md` + latest handoffs, `manual_attention.md` | Run all checks in §0.4 A; fix or file the three known failures |
| 6 | Vercel and Supabase dashboards | Answer questions 15, 18–21; write a one-page runbook |
| 7 | — | Each founder explains Embed's tenant isolation to the other on a whiteboard, with no notes |

When both founders can do day 7 comfortably, we've gone from 25% to the level an investor or an MD expects.

---

## 1. Where we really are

An honest inventory, taken from the repo rather than the website.

### 1.1 What exists

| Product | Status on website | What the repo shows |
|---|---|---|
| **Lineage** (OSS CLI + viewer) | Live | SQL Server and PostgreSQL scanning, column-level lineage, impact analysis CLI, viewer, share links, and now an MCP server (`tools/lineage-mcp`) and a Claude skill. Python 225 tests pass. **The PyPI release is still pending**, and the `noesis-lineage` name has not been reserved yet (`manual_attention.md`). |
| **Embed** (multi-tenant dashboards) | Live | Console, query engine with tenant-filter injection, Postgres/MySQL/SQL Server plus BigQuery/Snowflake/ClickHouse connectors, AI dashboard creation, scheduled reports, `noesis-embed@0.1.0` on npm, and an MCP server (`packages/embed-mcp`, still `private`). |
| **Atlas** (real-estate maps) | Live | Mumbai Metropolitan Region (39 micro-markets) and Bengaluru (13). Data is OpenStreetMap features plus 10 quarters of the data.gov.in House Price Index. **The MahaRERA project data was dropped** after we failed to get permission. Watches and alerts exist. |
| **Terra** | Early access | Spec only, plus the data layer inside Atlas. |
| **Patchwire** | Early access | Product page and PRD only. |
| **Tandem** | Early access | Product page and PRD only. |
| **Nook** | Early access | Product page and PRD only. |

### 1.2 Commercial facts

- **Pricing (INR/month):** Free, Embed Starter ₹2,999, Embed Growth ₹9,999, Atlas MMR ₹4,999, Noesis Suite ₹12,999.
- **Billing:** manual UPI QR, then UTR/proof check by an admin (CLAUDE.md rule 7). No card payments and no USD checkout.
- **Customers:** The Phase 3 handoff records "2 design partners embedded" as **user-confirmed, with no partner data recorded**. Paying customers: none recorded in the repo.
- **Team and pace:** About 300 commits across all branches (207 on `uat_v1`) from 2026-12-01 to 2026-12-10, from two git identities plus Claude. Seven product pages went up in ten days.
- **Distribution so far:** the marketing site (SEO health 62/100 per our own audit, **one referring domain**), an Instagram content plan, and an SEO/GEO master plan that ranks Patchwire and Tandem as the *first* SEO targets.
- **Known live defects:** canonical URLs point to the apex domain, which redirects to www; `/llms.txt` returns 404 in production; repo-wide lint, typecheck and one test fail on `main` (`manual_attention.md`).

### 1.3 Contradictions inside our own documents

A critic will find these within an hour, so we should find them first:

1. **"Talked to 40+ SaaS founders"** (`NOESIS_EMBED_CASE_STUDY.md`) against `Execution.md`, which plans to "interview 10 SaaS founders/CTOs", and handoffs that record no interview notes. If the 40 conversations happened, write them down. If they didn't, remove the claim before an investor reads it.
2. **`Execution.md` Phase 5 still says "billing (Razorpay)"**, and the Phase 5 handoff mentions Razorpay env vars, but CLAUDE.md rule 7 bans Razorpay. The docs need to agree.
3. **`Overview.md` says Atlas shows "registered projects, launches, supply"**, but the RERA data was removed. What we have is OSM land-use features and a city-level price index. That claim overstates the product.
4. **`purpose.md` lists three products. `Overview.md` lists seven.** The purpose was written for a data-visualisation company; the overview describes a studio. Which one are we?

---

## 2. Critic 1: the MD

*Persona: a VP Engineering or MD at a Mumbai BFSI or IT-services firm (Lower Parel, BKC, Powai, Thane). They run SQL Server estates with thousands of stored procedures, a data team of 20, and a procurement department.*

### 2.1 What they would ask

**"Who are you, and will you exist in 2028?"**
Our site describes a seven-product studio. From the buyer's side, seven products from a three-person team means each product gets about 0.4 of a person. Any MD who has been burned by an abandoned vendor will ask this first. Large Indian buyers also ask for GST registration, a registered company, a bank account in the company's name and a signed MSA. **[verify: do we have a Pvt Ltd and GST registration?]**

**"Lineage is free and open source. What do I pay for?"**
Our honest answer today is "nothing, unless you want hosted share links." OSS adoption only becomes revenue when the paid layer covers what *enterprises* need and individuals don't: SSO, audit, scheduled re-scans, migration reports, support SLAs and on-prem installs. We have built none of these.

**"Can it run inside our network?"**
Banks and insurers will not send metadata to a Vercel deployment. Lineage's local-first CLI is a real strength here, so we should lead with it. Embed is harder: the query engine runs on our Vercel functions and connects *to* the customer's database. For a BFSI buyer that means opening their database to the internet, and most will refuse. We need a story for this, such as a self-hosted query agent or a VPC deploy, or we accept that BFSI is not an Embed market.

**"Manual UPI billing? For a company invoice?"**
Corporate procurement pays by NEFT/RTGS against a GST invoice on 30–60 day terms. UPI QR suits individuals and very small companies. It does not suit an MD's purchase order. It also blocks every non-Indian customer, which matters because Embed's natural market is global SaaS (see Chargebee, §4).

**"Your security claims are good, but who checked them?"**
We have RLS tests, a security-reviewer agent and read-only connectors. The buyer will ask for a third-party pentest, ISO 27001 or SOC 2, a DPDP Act 2023 position and a data-processing agreement. A one-page "Trust" page that admits we have no certification yet but explains our controls is better than silence.

**"Why would my team use your dashboards instead of Metabase, Superset or Power BI Embedded, which we already know?"**
Fair. Our difference is server-side tenant isolation from a signed token plus low price. That matters to a *SaaS company* embedding analytics for its customers. It matters less to an internal BI team. **The MD is the right buyer for Lineage and the wrong buyer for Embed.**

### 2.2 What the MD would actually pay for

From the MD's point of view, the strongest thing we have is this:
> "Point the CLI at a SQL Server with 4,000 stored procedures. In an hour you get a map of what reads and writes what, column-level impact for any change, and an export your auditors and your migration partner can use."

That is a **migration and modernisation** product. Indian IT-services firms and banks are migrating SQL Server and Oracle estates to Postgres and the cloud right now, and the first months of every such project go into discovery, mostly done by hand in spreadsheets. A tool that cuts discovery from six weeks to one is worth lakhs per project, not ₹2,999 a month.

### 2.3 The MD's verdict

> "Come back with one product, a GST invoice, an on-prem option, a pilot proposal with a fixed fee and a written report at the end, and a reference from someone I know. Then we'll talk."

---

## 3. Critic 2: the Partner

*Persona: a YC group partner, or a seed investor at Peak XV Surge, Antler India or 100X.VC.*

### 3.1 What they would ask

**"What is the company?"**
In a YC interview you have ten minutes, and you lose the first two if you can't say what you do in one sentence. "A product studio building focused software across data, geo, developer tools, AI and cloud" is not one sentence; it's a portfolio. YC's published advice and partner commentary consistently favour teams focused on one product (§12). Investors also price focus as speed: a studio splits its effort, so each product moves slower than a focused competitor's.

**"How many users, and how fast is that number growing?"**
Today the honest numbers are about zero paying customers, two unrecorded design partners, one referring domain, and no PyPI downloads because the package isn't published. The code is impressive: about 2,250 tests, MCP servers and six data connectors in ten days. **That is exactly what worries an investor in 2026.** When Claude can write that much code, code volume stops being a signal. Distribution, customer pull and founder insight are what's scarce, and they are what we have least evidence for.

**"Why you?"**
Strong founder-market fit stories: "I spent four years at a bank mapping SQL Server stored procedures by hand", or "I ran analytics at a SaaS company and built tenant isolation twice." If one of us has that story, it belongs on the first slide. If neither does, pick the product where our experience is closest.

**"How big is it?"**
- Lineage: reported market estimates put data-lineage tools at about $2.1B in 2026, growing about 22% a year, with every major catalog vendor shipping MCP integrations in 2026. The market is real but crowded (Atlan, Collibra, Alation, MANTA/IBM, Octopai, Select Star). Our wedge, **legacy SQL Server stored procedures, local-first, agent-ready**, is narrow, which is good for a start.
- Embed: mid-market tools are reported at $500–5,000 per month. Explo was acquired by Omni in October 2025. Embeddable, Luzmo, Metabase, Draxlr and others compete. It's a real market, and we are priced at about one-tenth of the competition.
- Atlas: Indian proptech funding collapsed early in 2026 (one month reported down 99% year on year), and incumbents (PropEquity, Liases Foras, Square Yards' data business, P.E. Analytics) already sell data to lenders. Without RERA project data, Atlas has no data advantage.
- Patchwire, Tandem, Nook: each competes in a hot 2026 category (agent infrastructure, AI code migration, small-app hosting) against funded teams, and we have no code.

**"What do you know that others don't?"**
This is the hardest question and we need a real answer. A candidate: *"AI coding agents are being pointed at legacy enterprise databases, and they fail because they can't see what 4,000 stored procedures do. We give agents (and humans) a verified, local map of the database, through MCP. Every migration and every agent-written change starts with us."* That is a 2026-shaped insight, and our Lineage MCP work already points at it.

**"Are you default alive?"**
Our infrastructure costs are tiny (Vercel, shared Supabase), which is an advantage. Our time is the cost. How many months can the founders work without salary? That number is the runway, and the plan should be written around it.

### 3.2 The Partner's verdict

> "Strong builders, unclear company. Pick one product, get ten users who would be upset if it disappeared, show 15–20% weekly growth in some real metric for eight weeks, then apply. Right now you're applying with a portfolio of demos."

---

## 4. Case studies

These are founders and companies whose path is close to ours. The lesson for Noesis is in **bold**.

### 4.1 Indian developer-first companies

**Postman (Bengaluru, 2014).** Abhinav Asthana built it as a tool for his own API work. It grew through a free tool developers loved, with almost no early marketing, and later raised large rounds (reported $150M in 2020). **Lesson: a single free tool that a developer opens every day can become a platform. Lineage could be that tool, if it is published and easy to install.**

**BrowserStack (Mumbai, 2011).** Founded in Mumbai, it was bootstrapped for about seven years and took its first outside money, a reported $50M from Accel, in 2018. It sold a narrow, painful developer need (testing across real browsers) to a global market through self-serve card payments. **Lesson: Mumbai founders can build a global developer company without early VC, but it needs one sharp product and global payments from day one.**

**Chargebee (Chennai).** Krish Subramanian has said half the revenue came from North America from the start, because the local market wasn't enough. **Lesson: Embed's best buyers are global SaaS companies. INR-only UPI billing shuts them out.**

**Zoho (Chennai, bootstrapped).** Sridhar Vembu stresses reaching profitability early (Zoho did in its second year) and planning for fundraising being hard. Zoho is multi-product, but it became multi-product *after* being profitable with one. **Lesson: the studio model is earned, not where you start.**

**Atlan (data catalog, Indian founders).** It came out of SocialCops, a data-services company, where the team built internal tools for their own data projects and then productised them. It now sells "active metadata" and MCP context to enterprises. **Lesson: services-first is a legitimate way into data tooling. Paid lineage and migration-discovery projects can fund Lineage and show us what to build.** [verify details]

**SigNoz, Appsmith, ToolJet, Hasura (Indian open-source companies).** Each picked one open-source wedge (observability, internal tools, GraphQL), built a GitHub and Discord community, and sold a cloud or enterprise edition. **Lesson: the open-core playbook works from India, but each of them has one product, and their community work was a full-time job.** [verify current status of each]

### 4.2 Global open-source go-to-market

**Supabase.** It reached 100,000 GitHub stars in April 2026 and says it "never optimized for stars", treating them as a side effect of developers enjoying the product. Revenue estimates differ (Sacra: about $251M annualised in October 2026; another source: $70M ARR in early 2026). Average revenue per customer is reported as roughly flat near $700 a year, so growth comes from developer volume. **Lesson: OSS companies win on volume and delight, so the free tier must be excellent and installing it must take one command.**

**PostHog.** Reported ARR of about $57M in early 2026, with famously transparent, developer-voice marketing (public handbook, pricing calculator, blunt blog posts). **Lesson: a distinctive voice beats a polished brand. Our "provenance by default" and "human in control" principles could carry a voice like that.**

**Tailwind Labs, the warning.** In January 2026 Adam Wathan disclosed that revenue fell nearly 80% and the company laid off 75% of staff, reportedly because AI tools reduced the need for its paid products. **Lesson: if AI agents can produce what our paid tier sells (for example, dashboard code), the paid tier dies. Sell what agents can't produce: verified data, trust, isolation, provenance.**

**Explo acquired by Omni (October 2025).** An embedded-analytics startup was absorbed by a larger BI company. **Lesson: standalone embedded analytics is consolidating. Acquirers value customer bases, not features.**

### 4.3 What the 2026 numbers say

- YC Winter 2026: about 190 companies, about 65% AI-native, dominated by agent infrastructure and developer automation (reported). India-headquartered developer-tool companies were rare.
- Indian seed funding fell 37% year on year, to $698M in the first nine months of 2026 (Tracxn, reported), while **enterprise infrastructure was the fastest-growing sector (+436%)**. Investors favour proven bets and "stickiness": whether the product becomes part of a customer's daily workflow.
- Indian proptech: about $550M across 32 deals in 2025, then a sharp slowdown in early 2026 (reported).

**Combined reading:** money in 2026 goes to (a) AI and agent infrastructure, (b) enterprise infrastructure, and (c) teams with traction. Lineage with MCP sits in (a) and (b). Embed is (b) but crowded. Atlas is in a cold sector.

---

## 5. The founder's answer: focus

Having heard both critics, this is the position I would take.

### 5.1 The decision

**Make Noesis a one-product company for the next six months: Lineage, positioned as "the map of your legacy database, for humans and AI agents."** Keep Embed as the second, revenue-supporting product. Freeze everything else in public.

| Product | Decision for Dec 2026 – Jun 2027 | Why |
|---|---|---|
| **Lineage** | **Primary.** All growth effort goes here. | Free and local-first, so it passes security review. Agent-era insight (MCP). Clear paid add-ons (migration reports, enterprise). Matches Mumbai's BFSI and IT-services base. |
| **Embed** | **Secondary.** Sell to SaaS companies founder-to-founder; add global (USD) pricing; no new features unless a paying customer asks. | Already built, already on npm. Small revenue helps the "default alive" story. |
| **Atlas** | **Maintain only.** Keep it running, stop marketing it, try one B2B data deal (lender or developer) before investing more. | No data advantage without RERA; cold sector. |
| **Terra, Patchwire, Tandem, Nook** | **Remove from the public site or mark as "Labs".** Keep the PRDs. | Spec-only products on a public site hurt credibility with both critics. Five "early access" labels read as unfinished. |

The studio brand stays: "Lineage by Noesis" still works. But the **homepage leads with one product**, and the SEO plan's order (Patchwire first) gets reversed.

### 5.2 Why not lead with Embed?

Embed is the more obvious business: recurring SaaS revenue. But:
- It is the most crowded category, with funded competitors charging 10–30× our price.
- Its buyers are mostly outside India (Chargebee's lesson), and we can't take their money yet.
- It needs trust we haven't earned, since it connects to customers' production databases.

Lineage has the opposite profile: free to try, runs locally, nothing to trust, and the buyer is a developer who can install it in a minute. It is a better **top of funnel**. Lineage users at SaaS companies are also good Embed prospects later.

### 5.3 Answering the critics' hardest points

| Critic's point | Our answer or action |
|---|---|
| "Seven products, three people" | Six-month single focus, Labs page for the rest. |
| "Zero traction" | 90-day traction plan (§7), weekly public metrics. |
| "UPI only" | Add a GST invoice + NEFT path for companies, and decide on an international card processor (this needs a decision on CLAUDE.md rule 7; see §11). |
| "Can it run inside our network?" | Lineage already does. Make "nothing leaves your machine" the headline. |
| "Who checked your security?" | Trust page now; external pentest when the first enterprise pilot pays for it. |
| "Why you?" | Write down the founder story. If it's thin, run five paid migration-discovery engagements to earn it. |
| "40+ founders interviewed" | Prove it with notes, or delete the claim. |

---

## 6. What to add to the product

Prioritised by how directly each item creates users, revenue or trust. Effort estimates assume the current Claude-assisted pace.

### 6.1 Lineage (primary)

**P0: ship what exists (this week)**
- Publish `noesis-lineage` to PyPI, and reserve `noesis-lineage-mcp` (this also closes the dependency-confusion risk noted in `manual_attention.md`).
- A one-line install that works everywhere: `uvx noesis-lineage scan`, plus a `pipx` fallback and a Windows-friendly path. Many Mumbai SQL Server teams work on locked-down Windows machines.
- A sample database (AdventureWorks or a synthetic bank schema) so people can try it without connecting their own database.
- A 90-second demo video and a hosted example report.

**P1: growth features (weeks 2–6)**
- **Migration assessment report.** One command produces a PDF/HTML report for a SQL Server → PostgreSQL (or cloud) migration: object counts, dependency clusters, T-SQL features that don't translate (cursors, `MERGE`, temp tables, dynamic SQL), a suggested migration order and a complexity score. This is the paid artefact the MD wants, and what migration partners will resell.
- **GitHub Action / CI check: "lineage diff on PR."** When a PR changes a stored procedure or view, comment with the affected downstream objects and columns. This puts Lineage into the daily workflow (the "stickiness" investors look for) and spreads it to everyone who reviews the PR.
- **OpenLineage and dbt exports**, so Lineage output feeds into the catalogs enterprises already run (DataHub, OpenMetadata, Atlan).
- **MCP server, publicly released**, with a short guide: "Give Claude Code / Cursor / Codex the map of your database before it writes a migration." This is our agent-era wedge.

**P2: enterprise edition (paid, months 2–6)**
- Scheduled re-scans with change history ("what changed in the database this week").
- SSO, audit log and role-based share links.
- An on-prem / air-gapped bundle of the viewer (a static build plus the CLI).
- More dialects in order of Mumbai demand: Oracle PL/SQL (banks and insurers), then MySQL, then Snowflake.

### 6.2 Embed (secondary)

- **USD pricing and international payments.** Without them, the global SaaS market (where Embed's buyers are) can't pay us. Needs a decision under rule 7.
- **Reprice.** ₹2,999/month (about $35) for embedded analytics is so low that buyers will wonder whether it's serious. Consider ₹9,999 / $149 as the entry paid tier, keep the free development tier, and keep "no per-viewer fees" as the differentiator.
- **A self-hosted query agent:** a small process inside the customer's network that receives signed, pre-compiled queries. This answers the MD's "open my database to the internet?" objection and is the main enterprise unlock.
- **Vertical templates** for Indian B2B SaaS segments that sell dashboards to their own customers: logistics, HRMS/payroll, edtech, D2C operations.
- **"Ask your data" inside the embed**, built on the AI dashboard work (Phase 6.1), always constrained to the tenant's verified filter. This is the 2026 demo feature, and our tenant isolation makes it safer than most.

### 6.3 Platform and trust (applies to all products)

- **Fix the live defects first:** canonical URLs, `/llms.txt`, the lint/typecheck/test failures on `main`. A developer audience checks these things.
- A **Trust page**: data flows, what's stored, RLS and read-only design, the DPDP Act position, sub-processors (Vercel, Supabase) and an honest certification status.
- **Product analytics** (self-hosted or privacy-respecting) to measure activation: install → first scan → first share. We can't report growth we don't measure.
- **A public changelog and a public metrics page** (PostHog and Supabase style). Shipping speed is our real strength, so make it visible.
- **A community space** (Discord or GitHub Discussions) with a promised response time.
- **Company basics for enterprise buyers:** GST invoices, a standard MSA and DPA, a security questionnaire answered in advance.

---

## 7. Mumbai go-to-market playbook

### 7.1 Why Mumbai suits Lineage

- **Mumbai is India's BFSI capital.** Banks, NBFCs, insurers, mutual funds, brokers and exchanges, and their vendors, run large legacy SQL Server and Oracle estates full of stored procedures. Regulators (RBI, SEBI, IRDAI) increasingly ask for data lineage in reporting and audit.
- **Large IT-services and GCC presence** in Powai, Thane, Navi Mumbai and Goregaon, with migration and modernisation practices that need discovery tooling.
- **A growing SaaS and fintech scene**: the buyers for Embed.
- **A strong student pipeline** (IIT Bombay, VJTI, SPIT, DJ Sanghvi, Sardar Patel, NMIMS) for OSS contributors and early users.
- **An active developer meetup scene** in 2026: Mumbai Technology Meetup (#mumtechup, over a decade old), Mumbai Meets AI (six editions by October 2026), MongoDB User Group Mumbai, GDG/DevFest Mumbai (5 December 2026), a Codex community meetup with about 211 attendees, and others (§12).

### 7.2 The three audiences and how to reach each

| Audience | Where they are | What we give them | What we ask |
|---|---|---|---|
| **Individual developers and DBAs** | Meetups, LinkedIn, X, Reddit (r/SQLServer, r/dataengineering), Hacker News, college clubs | Free CLI, sample DB, talks, "Legacy SQL" content | Install, star, share a screenshot, file issues |
| **Data/engineering leads at BFSI and IT services** | LinkedIn, CXO breakfasts, industry associations, vendor events, warm intros | A free **"Lineage Clinic"**: we map one database in an afternoon, on their laptop, nothing leaves the building | A paid pilot (fixed fee) and a written reference |
| **SaaS founders/CTOs** (for Embed) | Founder communities, SaaSBOOMi, Mumbai Meets AI, Product Hunt, X | Founder-to-founder demo, migration help from Metabase iframes | Design-partner agreement → paid plan |

### 7.3 Tactics, in order of expected return

1. **Founder-led outreach, 20 conversations a week.** No agency, no ads. Each founder messages 10 people a week on LinkedIn: SQL Server DBAs, data engineering managers, BFSI tech leads, migration practice heads. The message offers the Lineage Clinic, not a sales demo. Track every conversation in a simple CRM sheet.
2. **Run our own meetup: "Legacy SQL Night Mumbai"** (monthly, 30–60 people). Format: one talk from us ("Mapping 4,000 stored procedures in an hour"), one from a practitioner (a bank DBA or migration lead), and open "bring your nastiest stored procedure" debugging. Host at a partner's office or a coworking space in BKC, Lower Parel or Powai. It costs pizza, and it makes us the people Mumbai associates with this problem.
3. **Speak at existing meetups:** Mumbai Technology Meetup (it runs a Sessionize call for speakers), Mumbai Meets AI (pitch the MCP angle: "giving agents a map of your database"), PyData/Python Mumbai (the CLI is Python), Postgres and MongoDB groups (migrations), DevFest/GDG Mumbai 2027.
4. **Partner with migration practices.** One partnership with a mid-size Mumbai IT-services firm that does SQL Server → cloud migrations can put Lineage into dozens of projects. Offer a partner licence for the migration assessment report, co-branded.
5. **Colleges: an OSS contributor programme.** Run "good first issue" sprints with IIT Bombay, VJTI and SPIT coding clubs: dialect parsers, test fixtures, docs translations. It feeds GitHub activity and gives us a hiring pipeline. Consider a small paid fellowship for top contributors.
6. **Content that answers the exact search.** Keep the SEO/GEO master plan, but **re-order it so Lineage comes first**. Write the pages a Mumbai DBA would search: "SQL Server stored procedure dependency map", "find which procedure writes to a table", "SQL Server to PostgreSQL migration assessment", "column-level lineage SQL Server free". Each page includes a runnable command.
7. **Launch moments, spaced out:** Show HN ("Lineage: local-first SQL Server lineage, now with an MCP server for AI agents"), Product Hunt, r/SQLServer, r/dataengineering, then the PyPI release announcement. Do them one at a time, two weeks apart, each with a fresh demo.
8. **Instagram: lower priority.** We have a working Instagram pipeline (`marketing/instagram/`), but DBAs and engineering managers buy on LinkedIn, GitHub and through word of mouth. Keep Instagram for brand and hiring, and move effort to **LinkedIn**: founder posts three times a week, short screen recordings of a real scan, and lessons from Lineage Clinics (anonymised).

### 7.4 The first 90 days (January – March 2027)

| Weeks | Goal | Concrete outputs |
|---|---|---|
| 1–2 | **Make it installable and credible** | PyPI release, sample DB, demo video, live-site fixes, Trust page, homepage refocused on Lineage, Labs page for the rest |
| 3–4 | **First 30 conversations** | Outreach running; 5 Lineage Clinics booked; talk submitted to two meetups; Show HN |
| 5–8 | **First paid pilot** | Migration assessment report shipped; first "Legacy SQL Night"; 2 fixed-fee pilots proposed; GitHub Action released |
| 9–12 | **Evidence for investors** | 10 active weekly teams, 1–2 paid pilots, 1 partner conversation with an IT-services firm, metrics page public, YC / accelerator applications submitted |

### 7.5 Budget

Most of this costs time, not money. A realistic cash budget for the quarter:
- Meetup venue, food and swag: about ₹15–25k per event.
- Domain, email, a basic CRM, a video tool: under ₹5k per month.
- Travel within Mumbai for clinics and meetings.
- **No paid ads** until activation is measured and the funnel converts.

---

## 8. Funding strategy

### 8.1 Do we need to raise now?

Not necessarily. Our infrastructure costs are close to zero, and the 2026 seed market favours "proven bets" (seed down 37% year on year, reported). **Raising with traction is much easier than raising without it.** So we stage it:

| Stage | When | Source | What to show |
|---|---|---|---|
| **0. Non-dilutive and credits** | Now | DPIIT recognition; Startup India Seed Fund Scheme (up to ₹20L reported, via an incubator); Maharashtra State Innovation Society programmes; cloud credits (Vercel, Supabase, AWS/GCP startup programmes) | Registered Pvt Ltd, a working product, a credible plan |
| **1. Incubation (Mumbai)** | Q1 2027 | SINE, IIT Bombay (up to three years' incubation, access to its seed funds, some for IIT Bombay-linked teams), other Mumbai incubators | Product, team, early users |
| **2. Angels / pre-seed** | After the first paid pilots | Mumbai Angels, Indian Angel Network, LetsVenture, 100X.VC (Mumbai-based), Titan Capital, Better Capital, operator angels from BFSI tech and SaaS | 10+ active teams, 1–2 paying customers, founder story |
| **3. Accelerator** | Apply in parallel; decide by results | Y Combinator (2026 batches skewed heavily to AI agents and developer tools, which fits Lineage + MCP), Antler India, Entrepreneur First, Peak XV Surge | Weekly growth rate, clear wedge, insight |
| **4. Seed** | Mid / late 2027 | Peak XV, Accel, Elevation, Blume, Lightspeed India, global developer-tool funds | Revenue growth, retention, a repeatable motion |

### 8.2 Before talking to any investor

- **Entity and compliance:** Pvt Ltd, DPIIT recognition, GST, founder agreement with vesting, IP assigned to the company. YC and Indian VCs often prefer a Delaware parent with an Indian subsidiary ("flip"); get advice before any money comes in, because flipping later costs more. **[verify current YC structure requirements]**
- **A clean story in one sentence:** "Noesis Lineage gives humans and AI agents a verified map of legacy SQL databases, so migrations and changes stop breaking production."
- **A data room:** product demo, metrics dashboard (weekly active scans, clinic → pilot conversion, revenue), customer quotes, cap table.
- **Remove unsupported claims** (the "40+ founders" line, Atlas "registered projects").

### 8.3 The YC application, specifically

YC's well-known advice is to grow 5–7% a week, build something people want, and talk to users. For us:
- **Apply with one product.** Mention the studio only as "we ship fast; here are six other things we built and parked."
- **Lead with the agent insight.** Our edge is MCP + local-first + legacy dialects.
- **Show weekly numbers,** even small ones: installs, weekly scanning teams, clinics, pilots.
- **Record the founder video** answering "why you?" with specific experience.
- **Expect the question "why not just use Atlan / DataHub?"** Answer: they're catalogs for modern stacks and need a platform team to install; we're a one-command tool for the legacy stored-procedure estates they parse poorly, and we run where data can't leave.

### 8.4 What the Partner would fund

Not "a studio with seven products." They would fund **"the default way AI agents and migration teams understand legacy databases,"** with evidence that developers adopt it without being pushed. Everything in §6 and §7 serves that one story.

---

## 9. Recent business models worth borrowing

| Model | Who does it | How it would work for Noesis |
|---|---|---|
| **Open core** | Supabase, PostHog, SigNoz | Lineage CLI free (Apache-2.0); paid enterprise: scheduled scans, SSO, audit, on-prem viewer, support |
| **Paid deliverable on top of free software** | Migration consultancies, audit tools | Fixed-fee "migration assessment report" per database, priced per object count; resold by IT-services partners |
| **Services-to-product** | Atlan (via SocialCops) | Paid Lineage Clinics and discovery engagements fund development and show us what to productise |
| **Usage-based with a generous free tier** | Supabase, Vercel, Resend | Embed: free development tier, pay per active tenant or query volume, no per-viewer fees |
| **MCP / agent distribution** | Catalog vendors in 2026 (Atlan, DataHub, Snowflake, Google Knowledge Catalog) | Lineage MCP listed in MCP directories and Claude/Cursor skill marketplaces; agents become a distribution channel |
| **Partner / channel licensing** | Many Indian enterprise software firms | IT-services firms license the assessment tool per project |
| **Data-as-a-service to institutions** | Square Yards' data intelligence platform | Atlas only: sell micro-market datasets to a lender or developer, *if* a licensed data advantage appears |
| **Public build in the open** | PostHog handbook, Supabase launch weeks | Public changelog, metrics page, "launch week" every quarter |

**One model to avoid:** selling dashboard *code* or *templates* as the paid product. AI agents can now generate those (the Tailwind lesson). Charge for verified data, isolation, provenance and accountability.

---

## 10. Metrics, milestones and kill criteria

### 10.1 What to measure weekly

| Funnel stage | Metric | Target by end of March 2027 |
|---|---|---|
| Awareness | Unique visitors to Lineage pages; GitHub stars | 2,000 / month; 300 stars |
| Activation | Installs (PyPI downloads); **first successful scan** (opt-in, anonymous count only) | 1,000 downloads; 150 first scans |
| Retention | **Teams scanning in 3 of the last 4 weeks** | 10 |
| Revenue | Paid pilots and Embed subscriptions | 2 pilots; 3 Embed paid accounts |
| Community | Meetup attendance; external contributors | 40 per event; 5 contributors |

Note: any usage telemetry must stay consistent with rule 10 ("Lineage CLI never uploads anything unless the user runs an explicit share command"). Telemetry must be **opt-in**, counts only, and documented. Otherwise use PyPI download stats and voluntary sign-ups.

### 10.2 Kill and pivot criteria (write them down now, while we're calm)

- If, after 90 days of real outreach, **fewer than 3 organisations** have run Lineage more than once without us present, the problem isn't painful enough in this form. Revisit the wedge: is it migration assessment specifically, or agent context?
- If Embed gets **no paying customer in 6 months** after global pricing launches, stop developing it and keep it in maintenance.
- If Atlas can't secure **one licensed data advantage or one B2B buyer** by mid-2027, archive it.

---

## 11. Open questions for the founders

These are decisions for the founders, not things research can settle:

1. **Founder-market fit:** which of us has lived the legacy-database or embedded-analytics pain, and for how long?
2. **Runway:** how many months can the founders work without salary? That number sets the fundraising timeline.
3. **Company structure:** is a Pvt Ltd registered, with DPIIT recognition and GST? Do we plan to flip to a US parent before any institutional round?
4. **Billing rule (CLAUDE.md rule 7):** manual UPI blocks corporate invoices and all international customers. Do we (a) add a GST invoice + NEFT path within the current rule, and (b) amend the rule to allow an international card processor for USD plans? This is a policy change, so it needs an explicit founder decision.
5. **The "40+ SaaS founders" claim:** is there a record? If not, remove it.
6. **The two Embed design partners:** who are they, are they still active, and would they give a reference or a quote?
7. **The public portfolio:** are we willing to move Terra, Patchwire, Tandem and Nook to a "Labs" page for six months?
8. **Atlas:** is there any path to licensed project-level data (RERA permission, a data partnership), or do we accept it as a side project?
9. **Fundraising appetite:** do we want venture scale (YC, seed, growth expectations), or a BrowserStack/Zoho-style bootstrapped path? Both are valid. They lead to different plans from month three onward.

---

## 12. Sources

Market and case-study figures are as reported by these sources, retrieved on 2026-12-10. Vendor blogs are biased toward their own products.

**Y Combinator and startup advice**
- [YC: Developer Tools startups (2026)](https://www.ycombinator.com/companies/industry/developer-tools)
- [YC: AI startups in India](https://www.ycombinator.com/companies/industry/ai/india)
- [Tech Bytes: YC W26 Demo Day, 190 startups, AI and developer tools](https://techbytes.app/posts/yc-w26-demo-day-190-startups-ai-developer-tools/)
- [TechCrunch: standout startups from YC's Demo Day (June 2026)](https://techcrunch.com/2026/06/18/the-11-standout-startups-from-YCs-demo-day-according-to-VCs/)
- [American Bazaar: YC W26 Demo Day and Indian-American entrepreneurs](https://americanbazaaronline.com/2026/03/31/yc-w26-demo-day-highlights-rising-influence-of-ia-entrepreneurs-477926/)
- [YC's Essential Startup Advice](https://www.ycombinator.com/blog/ycs-essential-startup-advice/)
- [Paul Graham: What I've Learned from Users](https://paulgraham.com/users.html)
- [Hacker News discussion on investor preference for single-product teams](https://news.ycombinator.com/item?id=9330124)
- [ENIAC: When startups shouldn't focus](https://eniac.vc/writings/when-startups-shouldnt-focus)

**Indian founder journeys**
- [Insight Partners: How Krish Subramanian built Chargebee out of India](https://www.insightpartners.com/ideas/how-krish-subramanian-built-global-saas-unicorn-chargebee-out-of-india/)
- [Inc42: Sridhar Vembu on Indian SaaS and the SMB opportunity](https://inc42.com/buzz/zohos-sridhar-vembu-on-the-big-moment-for-indian-saas-tapping-the-smb-potential-and-more)
- [TechCrunch: India's path to SaaS leadership (2021)](https://techcrunch.com/2021/08/20/indias-path-to-saas-leadership-is-clear-but-challenges-remain)
- [Inc42: Born-global Indian SaaS startups](https://inc42.com/buzz/startups-gaining-traction-outside/)
- [The CEO: India's fastest-growing SaaS companies](https://www.theceo.in/startups/indias-fastest-growing-saas-companies-lessons-for-startups)
- [Orange Owl: Indian SaaS unicorns](https://orangeowl.marketing/unicorn-chronicles/indian-saas-unicorns)

**Open-source go-to-market**
- [Supabase: 100,000 GitHub stars](https://supabase.com/blog/100000-github-stars)
- [Sacra: Supabase](https://sacra.com/c/supabase/)
- [Open Apps: Supabase's COSS growth playbook](https://openapps.pro/blog/from-1m-to-4m-developers-supabase-coss-growth-playbook)
- [Level Up Coding: How open-source projects make millions (PostHog, Tailwind figures)](https://levelup.gitconnected.com/how-open-source-projects-make-millions-arr-ff86dc377e66)
- [Landbase: Fastest-growing open-source dev tools (Feb 2026)](https://landbase.com/blog/fastest-growing-open-source-dev-tools)

**Embedded analytics market**
- [Embeddable: Explo alternatives (Omni acquisition of Explo)](https://embeddable.com/blog/explo-alternatives)
- [Luzmo: Metabase alternatives](https://www.luzmo.com/blog/metabase-alternatives)
- [Luzmo: Embeddable pricing](https://www.luzmo.com/blog/embeddable-pricing)
- [Holistics: 16 best embedded analytics tools (2026)](https://holistics.io/blog/best-embedded-analytics-tools)
- [Draxlr: Metabase alternatives for embedded analytics (2026)](https://www.draxlr.com/blogs/metabase-alternatives-for-embedded-analytics/)
- [DEV Community: Best embedded analytics tools for SaaS in 2026](https://dev.to/maxbonnard/best-embedded-analytics-tools-for-saas-in-2026-5d0o)

**Data lineage and MCP**
- [Atlan: Data lineage tools](https://atlan.com/data-lineage-tools)
- [Atlan: MCP-connected data catalog](https://atlan.com/know/mcp-connected-data-catalog/)
- [Google Cloud: Knowledge Catalog MCP overview](https://docs.cloud.google.com/dataplex/docs/mcp-overview?hl=en)
- [The Business Research Company: Data lineage tools market report](https://www.thebusinessresearchcompany.com/report/data-lineage-tools-market-report)
- [MarketResearch.com / Stratistics: Data lineage software forecasts](https://www.marketresearch.com/Stratistics-Market-Research-Consulting-v4058/Data-Lineage-Software-Forecasts-Global-44477829)
- [Grand View Research: Data lineage security market](https://www.grandviewresearch.com/industry-analysis/data-lineage-security-market-report)

**Indian funding**
- [Analytics India Magazine: India's seed funding falls 37% to $698M (Tracxn)](https://analyticsindiamag.com/ai-news/indias-seed-funding-falls-37-to-698-mn-as-investors-favour-proven-bets-tracxn-report)
- [Entrepreneur India: Peak XV backs five AI startups](https://india.entrepreneur.com/?p=93994)
- [Qubit Capital: India seed weekly roundup, March 2026](https://qubit.capital/blog/india-seed-weekly-funding-roundup-mar-7-14-2026)
- [Inc42: weekly funding roundup](https://inc42.com/buzz/from-boldfit-to-origin-indian-startups-raised-about-236-mn-this-week/)
- [ThePrint: The VCs powering India's AI boom](https://theprint.in/ground-reports/meet-the-vcs-powering-indias-ai-boom-old-rules-arent-working-anymore/2847737)
- [Startup India Schemes Playbook, June 2026 (PDF)](https://www.startupindia.gov.in/content/dam/startupindia/homebanners/Startup-Schemes-Playbook-June-2026.pdf)
- [myScheme: Startup India Seed Fund Scheme](https://myscheme.gov.in/schemes/sisfs-fs)
- [Startup Grants India: IITB-IoE Seed Fund at SINE](https://www.startupgrantsindia.com/sine-iitb-ioe-seed-fund-june-2026)
- [Startup Grants India: SIDBI Seed Fund at SINE](https://www.startupgrantsindia.com/sine-sidbi-seed-fund-june-2026)
- [Startup Grants India: EXIM Bank–SINE Seed Fund](https://www.startupgrantsindia.com/exim-bank-sine-seed-fund)
- [eChai: SINE, IIT Bombay funding](https://echai.ventures/explore/funding/sine-iit-bombay)

**Proptech (Atlas)**
- [Entrackr: Indian proptech raises $550M in 2025](https://entrackr.com/report/after-2024-revival-indian-proptech-raises-550-mn-in-2025-amid-full-stack-shift-and-ipo-wave-11069442)
- [Inc42: Square Yards' AI data intelligence](https://inc42.com/features/how-square-yards-is-turning-ai-data-intelligence-into-a-growth-engine/)
- [KPMG: Reimagining India's real estate landscape (May 2026, PDF)](https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2026/05/reimagining-indias-real-estate-landscape.pdf)
- [CB Insights: PropEquity](https://www.cbinsights.com/company/propequity)
- [NewsBytes: P.E. Analytics AI chatbot](https://www.newsbytesapp.com/news/business/pe-analytics-to-launch-ai-chatbot-for-real-estate-insights/tldr)

**Mumbai developer community**
- [dev.events: Mumbai meetups](https://dev.events/meetups/AS/IN/Mumbai)
- [Mumbai Technology Meetup](https://www.meetup.com/mumbai-technology-meetup/events/314975810/)
- [Sessionize: #mumtechup call for speakers](https://sessionize.com/mumtechup)
- [Mumbai Meets AI (Meetup)](https://www.meetup.com/mumbai-meets-ai/)
- [Mumbai Meets AI 06 (Luma)](https://luma.com/t7ifye5x)
- [MongoDB User Group Mumbai](https://www.meetup.com/mongodb-usergroup-mumbai/events/314194305/)
- [SudoMeet Codex community meetup (Luma)](https://luma.com/exg4kejt)

**Internal (this repo)**
- `Overview.md`, `purpose.md`, `Execution.md`, `NOESIS_EMBED_CASE_STUDY.md`
- `docs/handoffs/INDEX.md` and phase handoffs (3, 4, 5, 6.x)
- `manual_attention.md` (2026-12-10)
- `docs/seo_strategy/SEO-GEO-AEO-MASTER-PLAN.md`
- `packages/shared/src/billing.ts` (plan prices)
