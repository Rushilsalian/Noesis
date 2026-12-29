# Phase 4.5 — UI redesign of all Noesis sites

Runs after Phase 4 and before Phase 5.

## Read first
1. `CLAUDE.md`
2. `docs/handoffs/INDEX.md` + the latest handoff (Phase 4 and the marketing-site work)
3. `Overview.md` (brand and products)

Stop if the Phase 4 gate failed.

## Objective
One coherent, premium visual language across every Noesis site, delivered through a shared design system, without changing behaviour.

## MCP servers (free) — verify before starting
Configured in `.mcp.json` at the repo root:

| Server | Use |
|---|---|
| `shadcn` | Browse, search and install shadcn/ui components |
| `playwright` | Screenshots and flows at multiple widths |
| `chrome-devtools` | Performance traces, accessibility, console errors |
| `context7` | Current docs for Next.js, Tailwind, shadcn, ECharts, MapLibre, React Flow |
| `magicui` | Animated components for the marketing site only |
| `iconify` | Icon search (stick to one set, Lucide) |

Plus one open-source **skill** (not an MCP): **UI UX Pro Max** (MIT, github.com/nextlevelbuilder/ui-ux-pro-max-skill), a searchable database of UI styles, palettes, font pairings, chart types and UX rules. Install it into the project if missing:
`npx skills add https://github.com/nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max` (needs Python 3, already installed). Ask me before installing.

1. Run `/mcp` and confirm all six show **Connected**. If one fails, fix it or tell me which one before continuing.
2. If the repo has no `components.json`, plan shadcn init per app in step 3 (shadcn MCP needs it).

## Step 1 — Inventory every published site (data-engineer + visual-qa)
Find every deployable surface:
- Scan `apps/*`, `examples/*` and any `package.json` with `next`, `vite` or `astro`; read each `vercel.json` and `.vercel/project.json`.
- Run `vercel project ls` and `vercel ls <project>` to match folders to Vercel projects and production/preview URLs.
- Include non-app surfaces: the Lineage self-contained HTML (`noesis-lineage render`), docs pages, email templates (if any), and the Embed SDK default theme.

Write `docs/design/inventory.md`: app → Vercel project → URLs → routes (list every page in the App Router) → auth needed? → priority (P1 public-facing, P2 product, P3 internal).

Add `.design-artifacts/` to `.gitignore`.

## Step 2 — Baseline audit (visual-qa)
Run visual-qa against every P1 and P2 route (local `pnpm dev` or Vercel preview; use a test account for authenticated routes, never production customer data). Output `docs/design/audit-baseline.md`.

## Step 3 — Design direction (ui-designer, then I choose)
Query the ui-ux-pro-max skill with "B2B data visualisation SaaS, analytics, real estate maps, developer tool" (`--design-system`) and use its recommendations as input, not as the answer.
Produce `docs/design/direction.md` with **three** distinct directions for Noesis, each with:
- mood and principles (2–3 lines)
- colour tokens (light + dark), data-viz palettes
- type pairing (free commercial fonts), scale
- radius, elevation, motion
- one rendered sample: marketing hero + a dashboard card + an Atlas panel (build as a temporary route `/design-preview/<direction>` in apps/web and screenshot it with Playwright MCP)

**Stop and wait for my pick.** Then record the decision in the spec.

## Step 4 — Spec and design system (architect + ui-designer)
1. `/spec ui-redesign`: scope per app, file ownership, what is out of scope (no API/DB/auth changes).
2. Create or extend `packages/ui`:
   - tokens (CSS variables + Tailwind preset), dark mode
   - shadcn/ui components via the shadcn MCP, restyled through tokens
   - layout primitives: app shell, page header, sidebar, empty/loading/error states, data table, stat tile
3. Align `packages/charts` theme (axes, grid, tooltip, palettes) and the Atlas MapLibre style to the tokens.
4. Embed SDK: neutral default theme + documented theme tokens; customer theme overrides still win.
5. Remove the temporary `/design-preview` routes.

## Step 5 — Redesign per app (parallel worktrees)
| Order | App / surface | Owner | Focus |
|---|---|---|---|
| 1 | Marketing site | ui-designer + frontend | Hero with live product visuals, product sections (Lineage, Embed, Atlas), pricing, social proof, SEO metadata, OG images |
| 2 | Lineage viewer + `render` HTML | frontend | Graph styling, node types, detail panel, search, dark mode |
| 3 | Embed console | frontend | App shell, dataset editor, dashboard builder, onboarding checklist |
| 4 | Atlas | frontend | Map style, layer controls, micro-market panel, compare view |
| 5 | Docs + example host app | frontend | Readable docs layout, code blocks, example app showing a realistic SaaS |

Rules: UI-only; keep routes and APIs unchanged; keep e2e tests green (update selectors only if needed, to roles/test ids); no hard-coded colours; images optimised with next/image; respect SDK bundle budget.

## Step 6 — Verify (visual-qa + qa-engineer)
- visual-qa "after" run → `docs/design/audit-after.md` with before/after comparison per route.
- `pnpm lint typecheck test test:e2e` green.
- Vercel preview URLs for each app checked by me.

## Exit gate
- [ ] Inventory covers every Vercel project and route (cross-checked with `vercel project ls`)
- [ ] Direction chosen by me and recorded
- [ ] All apps use `packages/ui` tokens; grep finds no hard-coded hex colours in `apps/*` outside token files
- [ ] After-audit meets visual-qa targets on all P1/P2 routes
- [ ] All tests green; code-reviewer APPROVE
- [ ] I approve each app's preview before merge

## Handoff (required)
Run **handoff-writer** → `docs/handoffs/phase-4.5-handoff.md`. Include: inventory summary, chosen direction, token list, per-app before/after metrics table, preview URLs, open UI issues. "Start here" → `prompts/phase-5-launch.md`.
