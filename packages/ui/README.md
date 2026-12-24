# @noesis/ui

The Noesis design system (direction "Schematic", `docs/design/direction.md`): tokens, the Tailwind v4
theme, shadcn/ui components restyled through tokens, and layout primitives.

## Tokens

- `src/tokens/tokens.ts` is the single source of truth. Change values there, then run
  `node scripts/gen-ui-tokens.mjs` to regenerate `src/styles/tokens.css` (never edit it by hand).
  CI runs `--check`.
- `src/tokens/tokens.test.ts` asserts every contrast pair, the CVD separation of the palettes, ramp
  monotonicity and the Atlas choropleth composite (spec §4.2).
- DOM code uses CSS variables and token classes (`bg-card`, `text-muted-foreground`, `border-input`,
  `fill-chart-3`, `bg-map-land`, `text-h2`, `rounded-md`, `shadow-lg`, `ease-standard`). Only canvas
  and other non-CSS consumers import `@noesis/ui/tokens`.
- Tailwind's default palette is reset: `bg-white` or `text-slate-500` produce no CSS.
  `node scripts/check-no-hex.mjs` reports literal colours and palette classes.

## App setup

`app/globals.css`:

```css
@import "tailwindcss";
@import "@noesis/ui/styles.css";
@import "@noesis/ui/wayfinding.css"; /* apps/main-site only (docs/design/direction-control-room.md) */
@import "@noesis/ui/marketing.css"; /* Schematic marketing layer; apps/playnoesis only */
@source "../../../packages/ui/src";
```

`next.config.ts`: add `'@noesis/ui'` to `transpilePackages`.

## Fonts

Fonts are self-hosted with `next/font/google` in each app (`app/fonts.ts`). The font CSS variables
must be on `<html>` because `--font-sans` and the other font tokens are declared on `:root`:

| Token | next/font variable | Family | Weights | Preload |
|---|---|---|---|---|
| `--font-sans` | `--font-plex-sans` | IBM Plex Sans | 400, 500, 600 | yes |
| `--font-mono` | `--font-plex-mono` | IBM Plex Mono | 400, 500 | no |
| `--font-display` | `--font-newsreader` | Newsreader (variable, `opsz`) | variable | main-site only |

All three are SIL OFL 1.1. Every token falls back to a local install and then the system stack, so
the embed SDK and the standalone Lineage HTML need no font download.

## Theme (light, dark, system)

- Light is the default. Dark applies under `prefers-color-scheme: dark` unless `<html>` has
  `.light`, or always under a `.dark` ancestor (use `.dark` on a section to force a dark band).
- Root layout: `<html suppressHydrationWarning>` and `<head><ThemeScript /></head>`
  (`@noesis/ui/layout/theme-script`). The inline script applies the stored preference before paint.
- `ThemeToggle` (`@noesis/ui/layout/theme-toggle`) switches System, Light and Dark and stores the
  choice in `localStorage['noesis-theme']`.

## Components and layout

- shadcn components live once in `src/components` (`components.json` here; each app has a minimal
  `components.json` pointing at `@noesis/ui`). Add new ones with
  `npx -y shadcn@4.24.0 add <name> -c packages/ui`, then strip literal colours and keep token classes.
  Control heights: sm 28, md 32, lg 40 px.
- Layout primitives in `src/layout`: `AppShell`, `PageHeader`, `Sidebar`, `EmptyState`,
  `LoadingState`, `ErrorState`, `DataTable`, `StatTile`, `ThemeToggle`, `ThemeScript`.
- Hooks: `useReducedMotion`, `useInView`.
- Icons: Lucide only (`lucide-react`).
