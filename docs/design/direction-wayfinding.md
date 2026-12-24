# Marketing direction: Wayfinding

Status: founder asked for a new visual direction on 2026-12-24. Applies to `apps/main-site` only; the console, Lineage app, Atlas and docs stay on Schematic (`direction.md`).

**Idea:** Noesis helps you find your way around a database, so the site is drawn as a transit system. In the hero map a table is a station and a routine is a line that stops at what it reads, then what it writes. The map is the product's own impact trace on the CLI sample scan, and a test checks every relation against the scan fixture.

| Part | Rule |
|---|---|
| Colour | Signal yellow with ink is the brand. Each core product owns one line colour: Lineage blue, Embed red, GitQL green. Lab projects are neutral. Bands are full-bleed and fixed in both modes |
| Type | Atkinson Hyperlegible Next (all text) and Mono (code and identifiers only), OFL 1.1 |
| Structure | Rules and bands, not card grids. No kicker above headings. Numbers only where order matters |
| Motion | The map lines draw in once. Off under `prefers-reduced-motion` |

Styles: `@noesis/ui/wayfinding.css`. Tokens: `packages/ui/src/tokens/marketing.ts`, generated into `marketing-tokens.css` by `node scripts/gen-ui-tokens.mjs`. Contrast is enforced in `marketing.test.ts`.
