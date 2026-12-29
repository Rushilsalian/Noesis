# Marketing direction: Control room

Status: chosen by the founder on 2026-12-24 ("dark, technical look"), then adjusted the same day: logo colour unchanged, muted colours, new type, richer layouts. Applies to `apps/main-site` only; the console, Lineage app, Atlas and docs stay on Schematic (`direction.md`).

**Idea:** the database is a rail network and this is its control panel. A table is a station; a routine is a line that stops at what it reads, then what it writes. Selecting a table lights what a change would touch, and the readout below lists it. A test checks every relation against the CLI sample scan fixture.

| Part | Rule |
|---|---|
| Mode | Dark by default for everyone. Light is a stored choice; header, footer, heroes and product bands stay dark in both |
| Colour | Near-black. **The logo keeps its own blue** (`#1F4FD1` light, `#6F9BFF` dark), and that blue is the only saturated accent: selection and main actions. Product lines are muted (Lineage steel, Embed clay, GitQL sage). Lab projects are neutral |
| Type | Archivo, expanded for headings, and Martian Mono, condensed, for code and identifiers only. Both OFL 1.1 |
| Structure | Real product UI over illustration. Hairline rules, dense lists, title and lead side by side. No kicker above headings. Numbers only where order matters. No glow, glass or gradients |
| Motion | The map lines draw in once; a pulse runs along the affected lines on each selection. Off under `prefers-reduced-motion` |

Styles: `@noesis/ui/wayfinding.css`. Tokens: `packages/ui/src/tokens/marketing.ts`, generated into `marketing-tokens.css` by `node scripts/gen-ui-tokens.mjs`. Contrast is enforced in `marketing.test.ts`.
