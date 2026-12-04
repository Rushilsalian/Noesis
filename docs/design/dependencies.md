# Phase 4.5 W0: new dependencies (for the PR description)

CLAUDE.md requires a note for every new dependency. These are the only additions in W0, all from
`docs/specs/ui-redesign.md` §3.6, pinned exactly. All are MIT or ISC licensed.

| Dependency | Version | Added to | Why |
|---|---|---|---|
| `lucide-react` | 1.87.0 | `@noesis/ui`, `apps/web`, `apps/atlas`, `apps/main-site` | The one icon set (Lucide only). Per-icon ESM imports tree-shake to about 0.5–1 KB each; shadcn's default icon library. Apps get it directly because worktrees W1–W5 may not add dependencies. Never imported by `packages/embed-sdk` (verified: no `lucide`/`radix` strings in `packages/embed-sdk/dist`). |
| `radix-ui` | 1.8.1 | `@noesis/ui` | Primitives under the shadcn components (dialog, sheet, select, menus, tooltip and so on): focus management, keyboard support and ARIA. |
| `class-variance-authority` | 0.7.1 | `@noesis/ui` | Variant definitions for shadcn components (button, badge, alert). |
| `clsx` | 2.1.1 | `@noesis/ui` | Conditional class joining in `cn()`. |
| `tailwind-merge` | 3.7.3 | `@noesis/ui` | Resolves conflicting Tailwind classes in `cn()`; extended with the Noesis type scale (`text-h1` and so on). |
| `tw-animate-css` | 1.4.0 | `@noesis/ui` (CSS import) | CSS-only enter/exit animations used by shadcn overlays (replaces `tailwindcss-animate`); turned off under `prefers-reduced-motion` by the base layer. |

Workspace links (no new third-party code): `@noesis/ui` in `apps/web`, `apps/atlas`,
`apps/main-site`, `packages/charts`, `packages/lineage-viewer`; dev-only in `packages/embed-sdk`
(for the defaults-equal-tokens test; the SDK bundles only the tree-shaken token constants through
`@noesis/charts`).

Dev-only additions inside `@noesis/ui` reuse versions already in the lockfile: `react`/`react-dom`
19.2.9, `@types/react` 19.2.18, `@types/react-dom` 19.2.7, `@types/node` 24.19.4.

Not added (spec §3.6): `motion`/framer-motion (Magic UI effects are CSS plus an
IntersectionObserver hook), `@tailwindcss/typography`, `sonner`, `cmdk`, `@tanstack/react-table`.

shadcn components were installed with the pinned CLI `npx -y shadcn@4.24.0 add … -c packages/ui`
(the shadcn MCP server was unavailable), then restyled through tokens only.

## Vendored design-time tool (not a runtime dependency)

| Item | Version | Licence | Why |
|---|---|---|---|
| UI UX Pro Max skill (`.agents/skills/ui-ux-pro-max/`, `skills-lock.json`) | upstream commit `eceaaca` of `nextlevelbuilder/ui-ux-pro-max-skill` | MIT (`.agents/skills/ui-ux-pro-max/LICENSE`) | Named in the Phase 4.5 prompt and installed with the user's approval on 2026-12-04. It is a local search database of UI styles, palettes and UX rules that agents query while designing, never imported by any app or package and never shipped. `skillPath` in the lock file points at the git-ignored `.claude/skills` link the `skills` CLI creates. |
