# Phase prompt — Noesis marketing site

## Goal

Ship a public promotion website for Noesis (company + three products) inside the existing `apps/web` Next.js app, deployed on Vercel as `noesis-web`.

## Before you start

Read, in order: `CLAUDE.md`, `purpose.md`, `TechnicalArchitecture.md`, `Execution.md`, `docs/handoffs/INDEX.md` and the latest handoff. Then inspect `apps/web` to see what marketing/layout code already exists. Extend it; do not duplicate it.

## Decisions already made

- **Location:** `apps/web`, in a `(marketing)` route group. No new app, no new repo.
- **Hosting:** Vercel, Node.js runtime. No Docker, no long-running servers.
- **Content source:** `purpose.md` (mission, products, principles). Do not invent customers, metrics, testimonials, pricing or logos.
- **Stack:** Next.js App Router, TypeScript strict, Tailwind. Reuse `packages/charts` for any live demo visuals. Add no new dependency without a note in the PR description.
- **Conventions:** no `any`; default exports only for pages/layouts; Conventional Commits; one feature per branch (`feat/marketing-site`).

## Pages

| Route | Purpose |
|---|---|
| `/` | Hero (one-line mission), the three products as cards, shared principles, call to action |
| `/lineage` | Product page for Noesis Lineage. Keep the existing viewer route working. Add install snippet (`pip install noesis-lineage`) and a "never uploads unless you share" trust note |
| `/embed` | Product page for Noesis Embed: multi-tenant dashboards, server-side tenant isolation, SDK snippet |
| `/atlas` | Product page for Noesis Atlas: market maps and trends. Mark as "coming soon" if not live |
| `/about` | Mission, what we are not, principles |
| `/contact` | Contact or waitlist (see below) |

## Waitlist / contact

Default: a `mailto:` link or an external form URL taken from an env var. This needs no database.

Only if a stored waitlist is wanted: add a migration `<timestamp>_noesis_waitlist.sql` creating `noesis_waitlist` with RLS enabled and no public read policy, insert through a Zod-validated route handler using the service client (server only), with rate limiting. Do not log email addresses; log counts and hashes. This path requires `security-reviewer` before merge. Ask before taking it.

## Quality bar

- Responsive from 360px up; light and dark mode.
- Accessible: semantic landmarks, keyboard focus, alt text, contrast AA.
- Performance: Lighthouse performance and accessibility ≥ 90 on `/`; no large unoptimised images; use `next/image` and `next/font`.
- SEO: per-page `metadata`, Open Graph image, `sitemap.ts`, `robots.ts`.
- No secrets, no tracking scripts without being asked. Privacy-friendly analytics only if requested.
- Copy is plain and specific. No filler, no unverified claims.

## Workflow

1. `/spec marketing-site` (architect writes `docs/specs/marketing-site.md`). Stop and show it for approval.
2. `/build marketing-site` with `frontend` as the main implementer.
3. `qa-engineer`: Playwright smoke test for each route plus a basic a11y check.
4. `/gate`, then `code-reviewer`. Add `security-reviewer` only if the waitlist path is used.
5. Deploy a Vercel preview with `vercel`. Share the URL. Production (`vercel --prod`) only from `main`, after gates and my approval.
6. `/handoff marketing-site` with verified facts only (commands run, outputs, commits).

## Done when

- All routes render and link to each other; no placeholder text remains.
- `pnpm lint && pnpm typecheck && pnpm test` and `pnpm test:e2e` pass.
- Preview deployment is live and the quality bar is checked.
- Handoff written and `docs/handoffs/INDEX.md` updated.

## Stop and ask if

- A task seems to break a rule in `CLAUDE.md`.
- You need a new dependency, a database table, a custom domain or analytics.
- Product facts you need are not in `purpose.md` or the specs.
