# Spec — Phase 0 Foundation

> Status: APPROVED 2026-12-01 (decisions in §12) · Author: architect · Date: 2026-12-01
> Inputs: `CLAUDE.md`, `prompts/phase-0-foundation.md`, `TechnicalArchitecture.md` §2/3/7/8/9/11, `supabase/migrations/20261201000000_noesis_core.sql`, `docs/handoffs/setup-RUSHIL-handoff.md`.
> Length note: exceeds the 2-page target because Phase 0 spans 9 tasks; every section is decision-only.

## 1. Goal and non-goals
**Goal:** deployable pnpm/Turborepo monorepo; core migration + two follow-ups applied to dev project `whegskwiqjcllpwkfiro` (never `quuayvprtbwwvfkufyqc`); Supabase Auth (email OTP + Google) in `apps/web` and `apps/atlas`; sign-in → create workspace → console shell on a Vercel preview; CI green; RLS proven.
**Non-goals:** datasources, datasets, dashboards UI, embed tokens, API keys, Lineage viewer/CLI, Atlas data/MapLibre, billing, custom domains, production Supabase project, cron jobs, Sentry/pino.

## 2. Versions and toolchain (pin majors; agent confirms exact latest with `pnpm view <pkg> version`)
Node `engines: ">=24.0.0 <25"`, `.nvmrc` = `24`, `packageManager: "pnpm@10.34.9"`. Next.js **16.x** (uses `proxy.ts`, the renamed `middleware.ts`, Node runtime), React **19.2.x**, Tailwind **4.x** (`@tailwindcss/postcss`, CSS-first config), Turborepo **2.x**, Vitest **4.x** (root `test.projects`), ESLint **9.x flat** (`eslint.config.mjs`, `typescript-eslint`, `eslint-config-next`; `next lint` no longer exists, call `eslint` directly), Prettier 3.x, TypeScript **5.9.x**, Zod **4.x**, `@supabase/supabase-js` 2.x, `@supabase/ssr` latest 0.x, `server-only`, Playwright 1.x, `supabase` CLI 3.x as root devDependency (`pnpm supabase …`). If ESLint 10 / TypeScript 6 are stable and supported by `eslint-config-next` + `typescript-eslint`, still stay on 9 / 5.9 for Phase 0 (see Q9).

Internal packages are source-only (`exports` → `./src/*.ts`, `transpilePackages` in each `next.config.ts`), names `@noesis/{db,shared,charts,embed-sdk,query-engine}`, apps `web`, `atlas`, tests `@noesis/rls-tests`. Workspace globs: `apps/*`, `packages/*`, `tests/*`. Root `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `moduleResolution: "bundler"`. ESLint: `@typescript-eslint/no-explicit-any: error`, `import/no-default-export` except `apps/*/app/**/{page,layout,loading,error,not-found}.tsx` and config files; `no-restricted-imports` bans `@noesis/db/service` in `apps/*/components/**`, any `"use client"` file pattern dir (`**/*.client.tsx`), and `packages/embed-sdk/**`. `charts`, `embed-sdk`, `query-engine` are stubs (`package.json`, `tsconfig.json`, `src/index.ts` with `export {};`). `tools/lineage-cli` is not created in Phase 0.

`turbo.json`: tasks `build` (`dependsOn: ["^build"]`, outputs `.next/**`, `!.next/cache/**`, `env: ["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]` — Turbo 2 strict env mode hides undeclared vars), `lint`, `typecheck`, `test`, `dev` (`persistent`, `cache: false`). Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:rls`, `test:e2e`, `check:migrations`, `db:types`, `format`.

## 3. Contracts (`packages/shared/src`, owned by fullstack in 0.5)
- `common.ts`: `Uuid = z.uuid()`; `MemberRole = z.enum(['owner','admin','editor','viewer'])` (must match `noesis_member_role` order); `WorkspaceName = z.string().trim().min(1).max(80)`; `Slug = z.string().regex(/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/).refine(s => !s.includes('--') && !RESERVED_SLUGS.has(s))`; `RESERVED_SLUGS` = `app api auth admin new settings www noesis lineage atlas embed sign-in sign-out static _next`; `slugify(name): string` (NFKD, strip diacritics, lowercase, non-alnum → `-`, collapse, trim to 48; returns `''` if < 3 chars so UI asks for a slug).
- `errors.ts`: `ApiErrorCode = z.enum(['validation_failed','unauthenticated','forbidden','not_found','slug_taken','workspace_limit','unsupported_media_type','internal'])`; `ApiError = z.object({ error: z.object({ code: ApiErrorCode, message: z.string(), requestId: z.string(), details: z.array(z.object({ path: z.string(), message: z.string() })).optional() }) })`. Messages never contain SQL, emails, tokens or stack traces.
- `workspace.ts`: `Workspace = z.object({ id: Uuid, name: z.string(), slug: Slug, plan: z.string(), createdAt: z.iso.datetime({ offset: true }) })`; `CreateWorkspaceRequest = z.strictObject({ name: WorkspaceName, slug: Slug })` (slug required; UI pre-fills via `slugify`); `CreateWorkspaceResponse = z.object({ workspace: Workspace, role: z.literal('owner'), created: z.boolean() })`.

**Route `POST /api/v1/workspaces`** (`apps/web/app/api/v1/workspaces/route.ts`, `runtime = 'nodejs'`, `maxDuration = 10`, `dynamic = 'force-dynamic'`, `Cache-Control: no-store`):
| Result | Status |
|---|---|
| Created | 201 `{ created: true }` |
| Replay: slug exists, `created_by` = caller and caller is owner | 200 `{ created: false }` (idempotency) |
| Slug exists, other owner | 409 `slug_taken` |
| Caller already owns ≥ 10 workspaces | 403 `workspace_limit` |
| Not JSON / `Origin` present and ≠ request origin | 415 / 403 `forbidden` (CSRF guard; route handlers get no built-in origin check) |
| Zod fail / check-constraint 23514 | 400 `validation_failed` |
| No valid user (`auth.getUser()`, not `getSession()`) | 401 `unauthenticated` |
| Anything else | 500 `internal` (log `requestId`, PG error code; never the body) |

**Auth routes** (both apps, thin wrappers over `@noesis/db/auth`): `GET /auth/callback` handles `?code=` (PKCE `exchangeCodeForSession`) and `?token_hash=&type=` (`verifyOtp`); `next` accepted only if it starts with `/` and not `//` or `/\`, else `/app` (web) / `/map` (atlas); failure → `/sign-in?error=callback`. `POST /auth/sign-out` → `signOut()` → 303 `/`.

## 4. Database changes (db-engineer, task 0.4)
Core migration applied unchanged. Two follow-up migrations (never edit the core file):

**`20261201000100_noesis_create_workspace.sql`**
- `alter table public.noesis_workspaces add constraint noesis_workspaces_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$' and position('--' in slug) = 0)` and `noesis_workspaces_name_length check (char_length(name) between 1 and 80)`.
- `public.noesis_create_workspace(p_name text, p_slug text, p_owner uuid) returns public.noesis_workspaces`, `language plpgsql`, **security invoker**, `set search_path = ''`: raises `'noesis_workspace_limit'` (SQLSTATE P0001) if `p_owner` owns ≥ 10; inserts workspace (`created_by = p_owner`) and owner membership in one transaction → atomic, no compensation needed. `revoke execute … from public, anon, authenticated; grant execute … to service_role`.
- **Security fix (flag, Q7):** core policy `noesis_workspaces_update` lets admins update every column, incl. `plan` (Atlas plan gate, §6.4) and `created_by`. Fix with column privileges: `revoke update on public.noesis_workspaces from authenticated; grant update (name) on public.noesis_workspaces to authenticated;`. Slug changes go through a future server route.

**`20261201000200_noesis_storage_lineage.sql`**
`insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('noesis-lineage','noesis-lineage', false, 20971520, array['application/json']) on conflict (id) do nothing;` **No `storage.objects` policies**: all access via service client and signed URLs (Phase 1 decides the share flow; Vercel's 4.5 MB request body limit means Phase 1 must use signed *upload* URLs).

**Applying (no Docker):** `pnpm supabase init` (creates `supabase/config.jsonc` only) → `pnpm supabase link --project-ref whegskwiqjcllpwkfiro` → `pnpm supabase migration list` → **STOP and ask the human if the remote history lists versions not in our folder** (shared project; other products may use CLI migrations). Never run `migration repair`, `db pull`, `db reset` or `config push` (config push would overwrite shared Auth settings). Then `pnpm supabase db push`. Before push, check whether `postgis` is already installed (`create extension if not exists` would otherwise create a non-prefixed shared object — Q6).

**Types:** `scripts/gen-db-types.mjs` runs `supabase gen types typescript --project-id whegskwiqjcllpwkfiro --schema public` into `os.tmpdir()`, keeps only `noesis_*` keys under `Tables/Views/Functions/Enums/CompositeTypes`, fails if the format is unrecognised, writes `packages/db/src/types.ts`. Other products' table names must never reach this public repo.

**Observations for later phases (not fixed now):** (a) the core anon-revoke loop only covers tables that existed at that time, so every later migration must `revoke all … from anon` per new table (prefix check warns); (b) anon can read `owner_id`/`storage_path` of public lineage reports (Phase 1 review); (c) datasets/charts can reference a datasource/dataset in another workspace via plain FKs, so the Phase 2 query engine must assert same-workspace.

## 5. `scripts/check-migration-prefix.mjs` (db-engineer, 0.3)
Zero dependencies, Node 24. Scans `supabase/migrations/*.sql` (or paths passed as args); prints `file:line: rule: message`; exit 1 on any error.
1. **Tokenise first:** remove `--` and nested `/* */` comments only outside `'…'`, `E'…'`, `"…"` and `$tag$…$tag$`; keep line numbers. Dollar-quoted bodies **are** scanned (DDL in plpgsql/`execute` must also be prefixed). Case-insensitive, `\s+` between tokens.
2. **Identifier:** `IDENT = (?:"(?:[^"]|"")+"|[a-z_][a-z0-9_$]*)`, `QNAME = (?:IDENT\s*\.\s*)?IDENT`. Unquoted → lowercase; quoted → keep exact case (so `"Noesis_x"` fails). Names must match `^noesis_[a-z0-9_]+$`. Schema, if present, must be `public` (`extensions` only as the `with schema` target of an allowed extension).
3. **Create:** `\bcreate\s+(?:or\s+replace\s+)?(?:(?:unique|temp|temporary|unlogged|materialized|constraint|event)\s+)*(table|type|function|procedure|index|trigger|policy|view|sequence|domain|schema|rule|aggregate|operator)\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(QNAME)?` — a missing name (`create index on …`) fails. For index/trigger/policy/rule also parse `\bon\s+(QNAME)`: target must be a `public.noesis_*` table, except policies on `storage.objects` whose body must contain `bucket_id\s*=\s*'noesis-`. Triggers on `auth.*` fail.
4. **Alter/drop/truncate/comment:** `\b(alter|drop)\s+(table|type|function|…same kinds…)\s+(?:if\s+exists\s+)?(?:only\s+)?(QNAME)`, `\btruncate\s+(?:table\s+)?(QNAME)`, `\bcomment\s+on\s+\w+\s+(QNAME)` → must be `noesis_`. Always fail: `alter default privileges`, `create|alter|drop role`, `alter database|system|extension`, `drop extension`, `drop schema`.
5. **Extensions:** `create extension` only with `if not exists` and name in allow-list `{postgis}`; anything else fails.
6. **DML:** `insert into|update|delete from QNAME` target must be `public.noesis_*` or `storage.buckets`. For `storage.buckets` inserts, map the column list to the `values` tuples; `id` and `name` must be literals matching `^noesis-[a-z0-9-]+$`. `update`/`delete` on `storage.buckets` require `where id = 'noesis-…'`.
7. **RLS:** each `create table public.noesis_x` needs `alter table [public.]noesis_x enable row level security` in the same file. Missing `revoke … from anon` = warning only.
8. **Filenames:** `^\d{14}_noesis_[a-z0-9_]+\.sql$`.
9. **Escapes:** `format('…%I…')` placeholders inside `execute` are skipped with a warning, not an error. No inline-disable comments.
Tests: `scripts/check-migration-prefix.test.mjs` (`node --test`) with `scripts/__fixtures__/migrations/{pass,fail}/*.sql`, including the core migration (must pass), `-- create table users` (comment, must pass), `create table "Users"`, `create table if not exists public.foo`, `create or replace function auth.x`, `create index on public.noesis_x`, a bucket `'lineage'`, and `create policy p on storage.objects`.

## 6. Auth and sequence of calls
- `packages/db`: `browser.ts` (`createBrowserClient`), `server.ts` (`createServerClient` using `next/headers` cookies), `service.ts` (`import 'server-only'`; secret key; `auth: { persistSession: false }`), `proxy.ts` (`updateSession(request)` refreshes cookies and returns `{ response, user }`), `auth.ts` (callback handler and `safeNext`), `env.ts` (lazy Zod env read so `next build` never needs secrets), `types.ts` (generated). Subpath exports only (`@noesis/db/browser|server|service|proxy|auth|types`); there is no barrel, so `service` is never pulled in by accident.
- `apps/web/proxy.ts`: runs `updateSession` on all non-static paths; redirects unauthenticated `/app/:path*` to `/sign-in?next=…`. **`app/app/layout.tsx` checks `getUser()` again**, because the proxy is not a security boundary.
- **Sign-in:** the email form calls `signInWithOtp({ email, options: { emailRedirectTo: origin + '/auth/callback?next=…', shouldCreateUser: true } })`. A 6-digit code field (`verifyOtp({ type: 'email' })`) shows only if the shared template includes `{{ .Token }}` (Q5). Google calls `signInWithOAuth({ provider: 'google', options: { redirectTo: origin + '/auth/callback…' } })`. Always pass an explicit redirect: if it is not allow-listed, Supabase falls back to the **shared Site URL** (another product).
- **Console:** `/app` (server) lists memberships via the session client (RLS). With 0 memberships it goes to `/app/new`, otherwise to `/app/[slug]`. `/app/new` posts to the route below and then calls `router.push('/app/'+slug)`. `/app/[slug]` is the empty shell (workspace switcher, nav placeholders, sign-out). An unknown or forbidden slug returns `notFound()`.
- **Create workspace:** browser → `POST /api/v1/workspaces` (cookie) → proxy refresh → content-type/origin guard → Zod → `getUser()` → `service.rpc('noesis_create_workspace', { p_name, p_slug, p_owner: user.id })`. On 23505, service selects by slug: if the caller owns it → 200 replay, else 409. P0001 `noesis_workspace_limit` → 403. Success → 201. The owner always comes from the session, never from the body.
- **Atlas auth (decision):** `*.vercel.app` is a public-suffix domain, so cookies cannot be shared. **Each app signs in independently against the same Supabase project.** The user identity and memberships are the same; there is no cross-app SSO in Phase 0 (revisit when custom domains share a parent domain). Atlas has its own `/sign-in`, `/auth/callback`, `/auth/sign-out` and `proxy.ts` that protects `/map`, all built from the same `@noesis/db` helpers. `/map` is a placeholder that shows "Map arrives in Phase 4" and the signed-in user. No MapLibre dependency yet (the tile provider is undecided).
- **Supabase Auth changes (add only; record in handoff):** redirect URLs `http://localhost:3000/**`, `http://localhost:3001/**`, `https://noesis-web-*-rushil-salians-projects.vercel.app/**`, `https://noesis-atlas-*-rushil-salians-projects.vercel.app/**`, plus production aliases `https://noesis-web.vercel.app/**` and `https://noesis-atlas.vercel.app/**` if Vercel assigns them. Do not use a broad `*-rushil-salians-projects` pattern. Do not change the Site URL, email templates or SMTP. Enable Google only per Q3. The default SMTP's low hourly email limit affects manual testing; e2e avoids email (§9).

## 7. Env vars (`.env.example` names only)
| Name | web | atlas | Scope |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | Dev/Preview/Prod |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✓ | ✓ | Dev/Preview/Prod |
| `SUPABASE_SECRET_KEY` | ✓ (server only, never `NEXT_PUBLIC_`) | ✗ (not needed until Phase 4) | Dev/Preview/Prod, marked Sensitive |
| `ENABLE_EXPERIMENTAL_COREPACK=1` | ✓ | ✓ | Vercel build only (honours the `packageManager` pin) |
Reserved, not set in Phase 0: `NOESIS_ENCRYPTION_KEY`, `NOESIS_EMBED_SIGNING_KEY`, `CRON_SECRET`. Legacy `anon`/`service_role` JWT keys may be put in the same two variables if the project has no publishable/secret keys. Root `.env.example` (tests/scripts): `NOESIS_SUPABASE_DEV_REF`, `NOESIS_TEST_SUPABASE_URL`, `NOESIS_TEST_SUPABASE_PUBLISHABLE_KEY`, `NOESIS_TEST_SUPABASE_SECRET_KEY`, `PLAYWRIGHT_BASE_URL`. Local: `vercel env pull apps/web/.env.local --environment=development`. Phase 0 Production env vars point to the **dev** project (Q1).

## 8. Vercel and CI
**Vercel (0.8):** create projects `noesis-web` and `noesis-atlas` in scope `rushil-salians-projects` with Git integration to `Rushilsalian/Noesis`. Root Directory `apps/web` / `apps/atlas`, "include files outside root" on, Framework Next.js, Node 24.x. Install uses the default (`pnpm install --frozen-lockfile` at the repo root). Build: `cd ../.. && pnpm turbo run build --filter=web` (or `--filter=atlas`). Ignored Build Step: `npx turbo-ignore --fallback=HEAD^1`. `vercel.json` per app: `{ "regions": ["syd1"] }` (Supabase is in ap-southeast-2; the default iad1 would add about 200 ms per call). Keep fork-PR deployment protection and Vercel Authentication on previews. Hobby limits are ample: routes finish in under 1 s against `maxDuration = 10`, and there is no cron. Hobby is non-commercial (already flagged for Phase 5). No caching: all auth and console responses are dynamic.

**GitHub Actions `.github/workflows/ci.yml` (0.9):** triggers are `pull_request`, `push: main` and `workflow_dispatch`. **Never `pull_request_target`.** `permissions: contents: read`; per-ref concurrency with cancel. Actions are pinned by major for now (SHA pinning in Phase 5).
- Job `checks` (no secrets, runs on forks): checkout → `pnpm/action-setup@v4` (reads `packageManager`) → `actions/setup-node@v4` (`node-version: 24`, `cache: pnpm`) → `pnpm install --frozen-lockfile` → `node scripts/check-migration-prefix.mjs` → `node --test scripts/` → `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build` (placeholder `NEXT_PUBLIC_*` values `https://example.supabase.co` / `placeholder`).
- Job `db-tests` (`needs: checks`): runs only if `github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository`. GitHub Environment `supabase-dev` holds secrets `NOESIS_TEST_SUPABASE_URL`, `NOESIS_TEST_SUPABASE_PUBLISHABLE_KEY` and `NOESIS_TEST_SUPABASE_SECRET_KEY`. `concurrency: { group: supabase-dev, cancel-in-progress: false }` serialises runs against the shared database. Runs `pnpm test:rls`, then `pnpm -F web build && pnpm test:e2e` against `next start`. CI never runs migrations.

## 9. Security notes and edge cases
- Rule 3 conflicts (flagged): the core migration's `create extension postgis` (Q6), and inserting a row into Supabase-managed `storage.buckets` (explicitly required by task 0.4, `noesis-` prefixed). Type generation reads catalog metadata of the whole `public` schema, and the output is filtered before it is written.
- The secret key exists only in `packages/db/src/service.ts` (`server-only`) and Vercel server env, and an ESLint ban backs this up. Logs contain only `requestId`, user id, and the route and PG error code, never emails, cookies or bodies.
- The user who signs in may already exist in the shared `auth.users` from another product. Noesis access comes only from `noesis_workspace_members`.
- Double-submit is safe (200 replay). Concurrent creation with the same slug: one insert wins, and the other gets a 409 or a replay. If the membership insert fails, the whole function rolls back, so no orphan workspace is left.
- An expired or invalid OTP link goes to `/sign-in?error=callback`. A PKCE link opened in another browser fails, and the UI suggests the code or resending. Session refresh happens in the proxy, and server components never set cookies.
- Test-run guard: RLS/e2e helpers throw unless `new URL(NOESIS_TEST_SUPABASE_URL).hostname === 'whegskwiqjcllpwkfiro.supabase.co'`.

## 10. Test plan
- **Unit (Vitest):** `Slug`/`slugify`/reserved, `ApiError` shape, `safeNext` (open-redirect cases), env parsing, and the route handler with mocked clients (401, 400, 403 origin, 415, 409, 200 replay, 201, 403 limit, 500 without leak). The prefix checker uses `node --test` fixtures. The types filter is tested on a sample generated file.
- **RLS (`tests/rls`, Vitest, real dev project):** per run, `runId = crypto.randomUUID().slice(0,8)`. Users are created via `auth.admin.createUser({ email: 'noesis-rls+'+runId+'-{a,b,v}@example.com', email_confirm: true, app_metadata: { noesis_test: true } })`. Sessions use `auth.admin.generateLink({ type: 'magiclink' })` followed by `verifyOtp({ token_hash, type: 'magiclink' })` on a publishable-key client: no email is sent, and the test does not depend on the password provider. Fixtures go in via the service client only: WS-A (owner a, viewer v) and WS-B (owner b), each with a datasource (dummy ciphertext), dataset, dashboard, chart, query_log row, and private and public lineage reports. A storage object goes in `noesis-lineage`. Assertions:
  - b sees 0 rows of WS-A in every policy table (workspaces, members, datasets, dashboards, charts, private lineage).
  - anon gets a 42501 error or 0 rows on every `noesis_*` table, except public lineage rows.
  - Server-only tables return 0 rows even to WS-A's owner.
  - b cannot insert a dashboard into WS-A. v (viewer) cannot write. Admin/owner cannot update `plan`. `authenticated` cannot `rpc('noesis_create_workspace')` or insert workspaces/members directly.
  - anon and authenticated cannot list or download `noesis-lineage` objects.
  - Positive control: a sees its own rows.
  **Cleanup** in `afterAll` (also runs on failure): delete the storage object, then the workspaces (cascades) and lineage rows, then `auth.admin.deleteUser(id)` for the run's ids only. Never list or touch other users. If a crash leaves orphans, they are identifiable by the email pattern and the human removes them manually.
- **E2E (Playwright, `apps/web/e2e`):** unauthenticated `/app` → `/sign-in`. A test user session comes from `generateLink` → `GET /auth/callback?token_hash=…&type=magiclink&next=/app` → `/app/new` → create workspace → shell shows its name → sign-out. The same test, run manually on the preview URL, satisfies gate item 3. Atlas: `/map` redirects when signed out.
- **Performance:** workspace create p95 < 800 ms from syd1 on preview (spot-check with 10 requests).

**Exit-gate mapping:** prefix check → 0.3 + CI `checks`. Migration applied + types → 0.4 (`migration list` output and the `types.ts` diff go in the handoff). Sign-in → workspace → shell on preview → 0.6 + 0.8 + manual e2e. Atlas deployed → 0.7 + 0.8. RLS + CI green → 0.9 + 0.10. Reviews: security-reviewer covers both migrations, `packages/db`, auth routes, the workspace route and `ci.yml`; code-reviewer covers everything.

## 11. File ownership (disjoint; only 0.2 edits `pnpm-lock.yaml`/package manifests — later tasks that need a dependency rebase and run `pnpm install`, never hand-merge the lockfile)
| Task | Agent | Files |
|---|---|---|
| 0.2 | fullstack | root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.npmrc`, `.nvmrc`, `vitest.config.ts`; every `*/package.json` + `*/tsconfig.json`; `apps/{web,atlas}/{next.config.ts,postcss.config.mjs,next-env.d.ts}`; `packages/{charts,embed-sdk,query-engine}/**` stubs; `tests/rls/package.json` |
| 0.3 | db-engineer | `scripts/check-migration-prefix.mjs`, `scripts/check-migration-prefix.test.mjs`, `scripts/__fixtures__/**` |
| 0.4 | db-engineer | `supabase/config.jsonc`, `supabase/migrations/20261201000100_noesis_create_workspace.sql`, `supabase/migrations/20261201000200_noesis_storage_lineage.sql`, `scripts/gen-db-types.mjs`, `packages/db/src/types.ts` |
| 0.5 | fullstack | `packages/db/src/{browser,server,service,proxy,auth,env}.ts` + tests, `packages/shared/src/**`, `.env.example`, `apps/{web,atlas}/.env.example` |
| 0.6 API | fullstack | `apps/web/proxy.ts`, `apps/web/app/api/**`, `apps/web/app/auth/**`, `apps/web/lib/server/**` |
| 0.6 UI | frontend | `apps/web/app/{layout.tsx,globals.css,page.tsx}`, `apps/web/app/sign-in/**`, `apps/web/app/app/**`, `apps/web/components/**` |
| 0.7 | frontend | `apps/atlas/proxy.ts`, `apps/atlas/app/**`, `apps/atlas/components/**` |
| 0.8 | fullstack | `apps/{web,atlas}/vercel.json`, Vercel dashboard settings (no other files) |
| 0.9 | fullstack | `.github/workflows/ci.yml` |
| 0.10 | qa-engineer | `tests/rls/**` (except `package.json`), `apps/web/e2e/**`, `apps/web/playwright.config.ts` |

## 12. Decisions (human, 2026-12-01) — these override earlier sections
1. **Production = dev project for now.** Vercel Production env vars point to `whegskwiqjcllpwkfiro`; migrate to a dedicated production project later when required.
2. **Migration history:** db-engineer runs `migration list` at 0.4 and STOPS for the human if remote versions not in our folder exist.
3. **Email login only.** Google OAuth is NOT built in Phase 0 (no Google button, no provider change). Deviation from prompt task 0.6, recorded in the handoff.
4. **RLS and e2e tests run only locally on this machine.** No Supabase secret in GitHub. CI has only the `checks` job (no `db-tests` job, no `supabase-dev` Environment). Local run output is pasted into the handoff as gate evidence.
5. Shared email template unchanged; magic link is the primary flow (code field only if the template has `{{ .Token }}`).
6. **PostGIS:** db-engineer checks `pg_extension` first; if absent, `create extension if not exists postgis` from the core migration is approved. Record whether it was created or already present.
7. Approved: `noesis_create_workspace` and the column-grant fix (authenticated may update `name` only).
8. Approved: cap of 10 owned workspaces per user.
9. Stay on ESLint 9 / TypeScript 5.9 for Phase 0.
10. **Core schema was already applied by hand** to `whegskwiqjcllpwkfiro` (17 empty `noesis_` tables, 11 policies, 6 triggers, anon revokes — matching the core file by name; no CLI history table). Human approved (2026-12-01) a one-time `pnpm supabase migration repair --status applied 20261201000000` (history only, no schema change), then `db push` applies 0100 and 0200 after security review. `migration repair` remains forbidden otherwise. PostGIS 3.3.7 was already installed in schema `extensions` (not created by Noesis).
