# Phase 4.5 step 3: design directions

Status: **decided 2026-12-04.** The user left the choice to the recommendation, with one requirement: the marketing website must look classy, attractive and eye-catching. The MCP servers are for reference and ideas, not a mandate to use each one.

### Decision
- **Base system: Schematic** for every surface: tokens, type (IBM Plex Sans + Plex Mono), radius, elevation, motion, chart palettes. Used by the console, Lineage viewer and `render` HTML, docs, Atlas UI chrome and the example host.
- **Marketing site (`apps/main-site`): Schematic plus a marketing layer** to make it classy and eye-catching:
  - Newsreader (OFL 1.1) for display headlines only, with Plex for everything else.
  - Live product visuals in the hero (a real Lineage graph and real `@noesis/charts` charts, as in the preview).
  - Restrained motion: the blueprint grid, a slow beam or draw-in along graph edges, numbers that count up on scroll, borrowing ideas from Magic UI. All of it is off under `prefers-reduced-motion`, with no layout shift.
  - Generous whitespace and a dark hero band.
  - The motion layer stays on the marketing site only. Product apps keep Schematic's calm motion.
- **Atlas map: Cartograph's basemap treatment** (warm land, contour backdrop) under Schematic UI chrome. Choropleth ramps come from the Schematic sequential palette unless the step 4 contrast check on the warm basemap fails.
- **Embed SDK default:** Schematic neutrals with system fonts. Customer theme overrides still win.
- Prism is not used.

The proposal as written before the decision follows.

Inputs: `Overview.md` (brand: "See your data clearly"; four products), `docs/design/inventory.md` §4 (current baseline: one indigo palette per app, system fonts, `prefers-color-scheme` only, no `packages/ui`), and the UI UX Pro Max output in `.design-artifacts/uupm-design-system.txt`. I took these parts of the skill output: the Hero + Features + CTA page pattern, a 4.5:1 floor for CTA labels, visible focus rings, reduced-motion fallbacks, Lucide icons, and its checks at 375/768/1024/1440. I did not take its Cinzel / Josefin Sans pairing (luxury real-estate display fonts that don't suit a developer tool or dense dashboards) or its glassmorphism (backdrop blur costs paint time on maps and dashboards, and keeping text contrast is hard on a moving basemap). Narrower skill queries (typography "developer tool technical dashboard", chart "colorblind categorical") suggested Plex/JetBrains-style mono+sans pairings and said never to rely on colour alone. Both points are built into the directions below.

Live previews (temporary; `noindex`; not in any sitemap). **Removed in 3c32ae2** (Phase 4.5 W0). The tokens moved to `packages/ui/src/tokens/tokens.ts`; the screenshots in `.design-artifacts/direction/` are the record.

| Direction | Light | Dark |
|---|---|---|
| Index | `/design-preview` (removed in 3c32ae2) | n/a |
| Schematic | `/design-preview/schematic` (removed in 3c32ae2) | `/design-preview/schematic?scheme=dark` (removed) |
| Cartograph | `/design-preview/cartograph` (removed in 3c32ae2) | `/design-preview/cartograph?scheme=dark` (removed) |
| Prism | `/design-preview/prism` (removed in 3c32ae2) | `/design-preview/prism?scheme=dark` (removed) |

Each preview renders only that direction's tokens, set as `--dp-*` CSS variables on a wrapper from `apps/web/app/design-preview/<slug>/tokens.ts`. Every page shows (a) a marketing hero with a Lineage graph illustration, (b) Embed stat tiles and two real `@noesis/charts` ECharts cards (line and stacked bar), and (c) an Atlas micro-market panel beside a static SVG choropleth (no tile requests), followed by a token sheet.

## How the numbers were measured

- **Contrast**: WCAG 2.x relative-luminance ratio, computed for every pair listed. Body-text pairs need ≥ 4.5; UI boundaries (input borders, focus ring) need ≥ 3.0. All three directions pass every pair below in both modes. The lowest text pair in any direction is 5.02 (Schematic light, accent-fg on accent).
- **Composited pairs** (checked separately): the success badge text on its 10% tint is 5.31 / 7.39 (Schematic), 5.00 / 6.99 (Cartograph) and 4.70 / 9.11 (Prism), light / dark. Prism's hero glow is capped at 18% primary and 16% accent, so muted text on the glow stays ≥ 5.40 and the primary-coloured display word stays ≥ 4.50.
- **Colour-vision deficiency (CVD)**: each colour was simulated with Machado et al. 2009 matrices at full severity (protanopia, deuteranopia, tritanopia) in linear sRGB, then compared with CIEDE2000 (ΔE00). As a rule of thumb, ΔE00 ≥ 10 reads as clearly different side by side, and 5 to 10 is distinguishable next to each other but weak in a legend. Categorical palettes were picked by a hue-slot-constrained max-min search. Each slot keeps the same hue family in light and dark, so series 3 means the same thing in both modes.
- Every categorical colour is ≥ 3:1 against the card surface (WCAG 1.4.11 graphical objects) in both modes.
- Sequential ramps are monotonic in CIE L\*. In dark mode they run dark to light, so low values sink into the background.
- Diverging ramps have a neutral midpoint close to the mode's surface and a blue/teal/violet against orange/terracotta axis, never red against green.
- Rule for all directions: never rely on colour alone. Charts with more than five series use direct labels or a legend with values, and the Atlas choropleth always has a numeric legend and hover/focus values.

---

## Direction 1: Schematic

**Mood:** engineered precision, like a technical drawing of your data. Cool slate neutrals, one cobalt accent, hairline rules and a faint blueprint grid.
**Principles:** (1) structure is drawn with lines, not shadows; (2) density by default, which suits graphs, tables and the console; (3) one accent colour for meaning (selection, primary action, active data flow), with everything else neutral.

### Colour tokens

| Token | Light | Dark |
|---|---|---|
| `background` | `#F6F7F9` | `#0A0D12` |
| `foreground` | `#0D1522` | `#E6EBF2` |
| `surface` | `#FFFFFF` | `#11161E` |
| `muted` | `#ECEFF3` | `#19202A` |
| `muted-fg` | `#4A5567` | `#9AA5B5` |
| `border` | `#DCE1E8` | `#242D39` |
| `input` | `#7A8495` | `#5F6B7D` |
| `primary` | `#1F4FD1` | `#6F9BFF` |
| `primary-fg` | `#FFFFFF` | `#06101F` |
| `accent` | `#B45309` | `#F0A24A` |
| `accent-fg` | `#FFFFFF` | `#1A0F02` |
| `ring` | `#1F4FD1` | `#6F9BFF` |
| `success` | `#0F7046` | `#3CCB8A` |
| `warning` | `#965400` | `#F0B44C` |
| `danger` | `#C0262D` | `#FF6E6E` |
| `map-water` | `#DCE6F2` | `#0B1726` |
| `map-land` | `#F3F4F6` | `#141A22` |
| `map-road` | `#FFFFFF` | `#232B36` |
| `map-label` | `#4A5567` | `#9AA5B5` |

Measured contrast (WCAG 2.x ratio; text pairs need 4.5, UI boundaries 3.0):

| Pair (fg / bg) | Light | Dark |
|---|---|---|
| foreground / background | 17.07 | 16.24 |
| foreground / surface | 18.30 | 15.15 |
| foreground / muted | 15.87 | 13.68 |
| muted-fg / background | 7.03 | 7.81 |
| muted-fg / surface | 7.54 | 7.28 |
| muted-fg / muted | 6.53 | 6.57 |
| primary-fg / primary | 6.78 | 7.09 |
| accent-fg / accent | 5.02 | 8.96 |
| primary / background | 6.33 | 7.24 |
| primary / surface | 6.78 | 6.75 |
| success / surface | 6.13 | 8.73 |
| warning / surface | 5.89 | 9.80 |
| danger / surface | 5.90 | 6.66 |
| success / background | 5.72 | 9.36 |
| warning / background | 5.50 | 10.51 |
| danger / background | 5.51 | 7.14 |
| map-label / map-land | 6.85 | 7.02 |
| input / surface (UI boundary) | 3.78 | 3.36 |
| input / background (UI boundary) | 3.52 | 3.60 |
| ring / background (UI boundary) | 6.33 | 7.24 |
| ring / surface (UI boundary) | 6.78 | 6.75 |

Data-viz palettes:

| Palette | Light | Dark |
|---|---|---|
| Categorical 1–8 | `#1F4FD1` `#D97400` `#00A69B` `#7D3125` `#A57CF7` `#3E7D5C` `#875179` `#696900` | `#6F9BFF` `#F7B531` `#007D64` `#CF0E00` `#6E5D9C` `#8EEDB4` `#C4769A` `#A69D63` |
| Categorical contrast vs surface | 6.78 · 3.26 · 3.03 · 8.98 · 3.08 · 4.89 · 6.03 · 5.80 | 6.75 · 10.03 · 3.56 · 3.21 · 3.20 · 12.89 · 5.53 · 6.59 |
| Categorical min ΔE00, all 8 / first 5 (normal · protan · deutan · tritan) | nor 17.5/24.5 · pro 11.5/17.4 · deu 11.0/19.0 · tri 13.8/23.5 | nor 19.5/26.2 · pro 14.8/20.2 · deu 16.6/20.8 · tri 14.9/19.6 |
| Sequential 1–7 | `#E8EFFC` `#C6D6F7` `#9DB8F0` `#6F94E6` `#4570D8` `#2552BE` `#173A8C` | `#13203A` `#1A3160` `#22468C` `#2F5DB8` `#4C7FE0` `#7FA6F5` `#BDD0FF` |
| Sequential L* (monotonic) | 94.3 → 85.4 → 74.7 → 61.9 → 49.3 → 38.1 → 27.0 | 12.5 → 21.1 → 30.9 → 41.0 → 54.1 → 68.3 → 83.5 |
| Sequential min adjacent ΔE00 (worst CVD) | 8.4 | 7.1 |
| Diverging 1–7 (mid = 4) | `#1A4FA8` `#5A86CF` `#A9C1E8` `#F1F1EF` `#F0C48F` `#D98A2B` `#9A5410` | `#8DB2FF` `#4F7ED6` `#2A4677` `#22262C` `#7A5226` `#C98431` `#F5B866` |
| Diverging arm separation ΔE00 (worst CVD) | 34.4 | 38.2 |

Notes: `accent` (amber) is for highlights such as "new" tags and the Lineage "writes" badge. It is never body text on light backgrounds; use `accent-fg` on an `accent` fill (5.02). `border` is decorative only, and every interactive boundary uses `input`.

### Type

| Role | Font | Licence |
|---|---|---|
| Display + UI | IBM Plex Sans (600 for display, tracking -0.025em) | SIL OFL 1.1 |
| Code, SQL, figures, eyebrows | IBM Plex Mono | SIL OFL 1.1 |

Scale (minor third, dense 15 px UI body): display 56 · h1 36 · h2 24 · h3 18 · body 15 · small 13 · caption 12 px. Line height 1.5. Tabular numerals in tables and stat tiles.

### Radius, elevation, motion

- Radius: sm 2 · md 4 · lg 6 · xl 8 px.
- Elevation: borders carry structure, and shadows are near-flat. Light: `sm 0 1px 0 rgba(13,21,34,.05)`, `md 0 1px 2px rgba(13,21,34,.06) + 1px ring .04`, `lg 0 12px 28px -12px rgba(13,21,34,.22)`. Dark: the same steps on black at 0.5 to 0.7 opacity. In dark mode, depth comes from `surface` being lighter than `background`.
- Motion: fast 100 · base 160 · slow 240 ms, easing `cubic-bezier(0.2, 0, 0, 1)`, with no overshoot. The only looping motion is the dashed "active data flow" on selected Lineage edges.
- Reduced motion: all animations off, transitions about 0 ms, and the flow edges render as static dashes.

### Mapping

- **Lineage graph:** rectangular nodes (2 px radius) with a type dot (table = cat-1 cobalt, procedure = cat-2 orange, view = cat-3 teal). The selected procedure gets a 2 px primary stroke and a 14% primary halo. Read/write edges turn primary with the dashed flow, and other edges use `input` grey. This works for 1,000+ nodes because nothing relies on shadow.
- **Embed SDK neutral default:** this direction is close to neutral already. The SDK default would use the slate neutrals, a system font stack (no font download, which keeps the < 150 KB gzipped budget), radius 4, and no shadows. Cobalt is only the fallback primary. Customer `--noesis-*` overrides keep winning.
- **Atlas basemap:** cool grey land, pale steel-blue water, white roads, slate labels with surface halos. The blue sequential ramp sits on top, and the single accent stays free for the selected micro-market outline. In dark mode: near-black land, deep navy water, dark-to-bright ramp.

---

## Direction 2: Cartograph

**Mood:** editorial and cartographic, like a well-made atlas. Warm paper neutrals, deep teal with a terracotta accent, a serif display face and faint topographic contour lines.
**Principles:** (1) every figure has a source and date, typeset like a caption; (2) warmth and calm, with generous spacing and soft paper shadows; (3) the map is the hero, so UI colours step back from the basemap.

### Colour tokens

| Token | Light | Dark |
|---|---|---|
| `background` | `#F8F6F1` | `#13120F` |
| `foreground` | `#1C1A16` | `#ECE6DA` |
| `surface` | `#FFFEFB` | `#1B1A16` |
| `muted` | `#EFEBE2` | `#25231E` |
| `muted-fg` | `#5C5549` | `#A89F90` |
| `border` | `#E2DCCF` | `#302D27` |
| `input` | `#8A8172` | `#6C6558` |
| `primary` | `#0D6B5B` | `#4FBFA4` |
| `primary-fg` | `#FFFFFF` | `#07170F` |
| `accent` | `#B04E26` | `#E8926A` |
| `accent-fg` | `#FFFFFF` | `#1E0C04` |
| `ring` | `#0D6B5B` | `#4FBFA4` |
| `success` | `#2E7337` | `#7CC489` |
| `warning` | `#8E5B08` | `#E2B35C` |
| `danger` | `#B0281F` | `#F2826D` |
| `map-water` | `#D5E3E2` | `#0F1D1D` |
| `map-land` | `#F1EDE4` | `#1B1A16` |
| `map-road` | `#FFFEFB` | `#2C2A24` |
| `map-label` | `#5C5549` | `#A89F90` |

Measured contrast (WCAG 2.x ratio; text pairs need 4.5, UI boundaries 3.0):

| Pair (fg / bg) | Light | Dark |
|---|---|---|
| foreground / background | 16.09 | 15.07 |
| foreground / surface | 17.23 | 14.01 |
| foreground / muted | 14.60 | 12.63 |
| muted-fg / background | 6.82 | 7.16 |
| muted-fg / surface | 7.30 | 6.66 |
| muted-fg / muted | 6.19 | 6.00 |
| primary-fg / primary | 6.42 | 8.19 |
| accent-fg / accent | 5.30 | 7.89 |
| primary / background | 5.94 | 8.31 |
| primary / surface | 6.37 | 7.73 |
| success / surface | 5.75 | 8.39 |
| warning / surface | 5.70 | 8.99 |
| danger / surface | 6.57 | 6.79 |
| success / background | 5.37 | 9.02 |
| warning / background | 5.33 | 9.67 |
| danger / background | 6.13 | 7.30 |
| map-label / map-land | 6.31 | 6.66 |
| input / surface (UI boundary) | 3.81 | 3.02 |
| input / background (UI boundary) | 3.56 | 3.25 |
| ring / background (UI boundary) | 5.94 | 8.31 |
| ring / surface (UI boundary) | 6.37 | 7.73 |

Data-viz palettes:

| Palette | Light | Dark |
|---|---|---|
| Categorical 1–8 | `#0D6B5B` `#CF813E` `#2F95ED` `#5E4209` `#9C3E95` `#677345` `#7D3E3E` `#518787` | `#4FBFA4` `#A65611` `#5864B0` `#EDDA5F` `#E388E3` `#90A653` `#B0736A` `#3A8C91` |
| Categorical contrast vs surface | 6.37 · 3.03 · 3.13 · 9.22 · 5.89 · 5.06 · 7.92 · 4.03 | 7.73 · 3.28 · 3.20 · 12.27 · 7.38 · 6.44 · 4.57 · 4.43 |
| Categorical min ΔE00, all 8 / first 5 (normal · protan · deutan · tritan) | nor 14.8/31.4 · pro 9.6/19.8 · deu 9.9/16.6 · tri 8.4/15.9 | nor 19.0/30.0 · pro 15.6/18.6 · deu 11.8/18.8 · tri 11.3/18.7 |
| Sequential 1–7 | `#F6F3E2` `#D2DFBC` `#A2C6A2` `#6DA993` `#3E8A7E` `#1B6965` `#0C464B` | `#14231F` `#173A33` `#1D5448` `#2A705D` `#3F8F73` `#6DB38E` `#B7DDB2` |
| Sequential L* (monotonic) | 95.7 → 87.0 → 76.5 → 64.8 → 52.6 → 40.0 → 26.6 | 12.3 → 21.8 → 32.0 → 42.6 → 54.0 → 67.6 → 84.5 |
| Sequential min adjacent ΔE00 (worst CVD) | 6.7 | 6.1 |
| Diverging 1–7 (mid = 4) | `#0F5F57` `#4E9A8D` `#A9D3C8` `#F4F1EA` `#E9BE9A` `#C77A4B` `#8C3F1C` | `#6FD0BA` `#2F8C7A` `#1E4A42` `#24221E` `#6A3D26` `#B8693E` `#F2A57E` |
| Diverging arm separation ΔE00 (worst CVD) | 12.5 | 11.4 |

Notes: the terracotta `accent` is used for project markers and highlights. On light backgrounds it is text-safe only on its own fill (5.30). The categorical palette has lower chroma, which suits the earthy mood, so series 6 to 8 need direct labels more than in the other two directions.

### Type

| Role | Font | Licence |
|---|---|---|
| Display (headlines, panel titles, stat numerals) | Newsreader (variable, optical size, 500) | SIL OFL 1.1 |
| UI + body | Public Sans (variable) | SIL OFL 1.1 |
| Code, SQL | JetBrains Mono | SIL OFL 1.1 |

Scale (major third, 16 px body): display 61 · h1 39 · h2 25 · h3 20 · body 16 · small 14 · caption 12 px. Line height 1.6.

### Radius, elevation, motion

- Radius: sm 4 · md 8 · lg 12 · xl 16 px.
- Elevation: soft warm paper shadows. Light: `sm 0 1px 2px rgba(60,44,20,.06)`, `md 0 2px 8px -2px rgba(60,44,20,.10) + 0 1px 2px .06`, `lg 0 18px 40px -18px rgba(60,44,20,.28)`. Dark: black at 0.4 to 0.75 opacity.
- Motion: fast 150 · base 240 · slow 400 ms, easing `cubic-bezier(0.32, 0.72, 0, 1)` (gentle deceleration). Map camera moves would use about 800 ms fly-to.
- Reduced motion: no fly-to (jump instead), no entrance movement, transitions about 0 ms.

### Mapping

- **Lineage graph:** rounded nodes (8 px) on warm paper. It reads well for a shared report, but the serif display and warm tones feel less "developer tool" in the CLI's HTML render.
- **Embed SDK neutral default:** this direction is *not* neutral, because the warm paper tint and serif would leak into customers' apps. The SDK would need a separate cool-grey default, so the family would have two looks.
- **Atlas basemap:** the strongest fit of the three. Warm land, sea-green water, cream roads and an earthy yellow-green-to-teal ramp read like a printed survey map. In dark mode the land is an ink tone and the ramp brightens toward pale green.

---

## Direction 3: Prism

**Mood:** bright, fast product polish, like dashboards that feel alive. Near-white or near-black canvases, electric violet with a lime spark, large tight geometric headlines and a soft colour glow in the hero.
**Principles:** (1) clear, confident hierarchy with large display type, generous radius and layered elevation; (2) motion as feedback, with emphasised easing on press and hover and nothing ambient except the hero glow; (3) the most vivid data colours, for presentation-grade charts.

### Colour tokens

| Token | Light | Dark |
|---|---|---|
| `background` | `#FBFBFD` | `#08080C` |
| `foreground` | `#0B0B12` | `#EDEDF5` |
| `surface` | `#FFFFFF` | `#111118` |
| `muted` | `#F1F1F6` | `#1A1A23` |
| `muted-fg` | `#555469` | `#A2A1B6` |
| `border` | `#E4E4EC` | `#26262F` |
| `input` | `#838298` | `#636276` |
| `primary` | `#5B3DF5` | `#9D8BFF` |
| `primary-fg` | `#FFFFFF` | `#0C0718` |
| `accent` | `#C8F542` | `#C8F542` |
| `accent-fg` | `#141A05` | `#141A05` |
| `ring` | `#5B3DF5` | `#9D8BFF` |
| `success` | `#0B7A4B` | `#4ADE9A` |
| `warning` | `#9A5800` | `#F5B84A` |
| `danger` | `#D0213C` | `#FF6B81` |
| `map-water` | `#E3E1F7` | `#100E22` |
| `map-land` | `#F6F6FA` | `#14141C` |
| `map-road` | `#FFFFFF` | `#22222D` |
| `map-label` | `#555469` | `#A2A1B6` |

Measured contrast (WCAG 2.x ratio; text pairs need 4.5, UI boundaries 3.0):

| Pair (fg / bg) | Light | Dark |
|---|---|---|
| foreground / background | 18.98 | 17.17 |
| foreground / surface | 19.61 | 16.14 |
| foreground / muted | 17.42 | 14.83 |
| muted-fg / background | 7.11 | 7.91 |
| muted-fg / surface | 7.35 | 7.44 |
| muted-fg / muted | 6.53 | 6.83 |
| primary-fg / primary | 6.12 | 7.15 |
| accent-fg / accent | 14.07 | 14.07 |
| primary / background | 5.92 | 7.21 |
| primary / surface | 6.12 | 6.78 |
| success / surface | 5.39 | 10.93 |
| warning / surface | 5.57 | 10.60 |
| danger / surface | 5.30 | 6.87 |
| success / background | 5.21 | 11.62 |
| warning / background | 5.39 | 11.27 |
| danger / background | 5.12 | 7.30 |
| map-label / map-land | 6.82 | 7.25 |
| input / surface (UI boundary) | 3.74 | 3.17 |
| input / background (UI boundary) | 3.62 | 3.37 |
| ring / background (UI boundary) | 5.92 | 7.21 |
| ring / surface (UI boundary) | 6.12 | 6.78 |

Data-viz palettes:

| Palette | Light | Dark |
|---|---|---|
| Categorical 1–8 | `#5B3DF5` `#ED6F00` `#11A692` `#911D44` `#3F6900` `#1D4C91` `#BE7CCF` `#7D7725` | `#9D8BFF` `#BA3E00` `#00F7D6` `#D96C91` `#B6D957` `#3566B0` `#BA70BA` `#A69842` |
| Categorical contrast vs surface | 6.12 · 3.05 · 3.05 · 8.53 · 6.50 · 8.42 · 3.01 · 4.63 | 6.78 · 3.38 · 13.67 · 5.82 · 11.68 · 3.29 · 5.47 · 6.44 |
| Categorical min ΔE00, all 8 / first 5 (normal · protan · deutan · tritan) | nor 14.9/31.2 · pro 6.8/13.7 · deu 9.7/13.7 · tri 11.7/20.7 | nor 13.6/27.0 · pro 9.9/20.6 · deu 11.4/18.1 · tri 10.2/17.7 |
| Sequential 1–7 | `#EFEBFF` `#D6CCFF` `#B6A5FF` `#937BFB` `#7156EE` `#5236D2` `#37219A` | `#17132E` `#241C4F` `#33287A` `#4836A8` `#6750D6` `#9480F5` `#CFC4FF` |
| Sequential L* (monotonic) | 93.9 → 84.3 → 72.3 → 59.3 → 47.4 → 36.1 → 24.4 | 7.6 → 14.2 → 22.4 → 31.4 → 43.5 → 60.2 → 81.8 |
| Sequential min adjacent ΔE00 (worst CVD) | 6.6 | 5.9 |
| Diverging 1–7 (mid = 4) | `#4A2EC9` `#8A74EE` `#CCC2F7` `#F3F2F7` `#F7C39C` `#E57F3A` `#A8470A` | `#B4A6FF` `#6E58DC` `#352A6E` `#1E1E26` `#7A3E1A` `#D9702E` `#FFB27A` |
| Diverging arm separation ΔE00 (worst CVD) | 23.7 | 31.6 |

Notes: lime `accent` (`#C8F542`) is a fill-only colour, used with `accent-fg` (14.07). It must never be text or an icon on light backgrounds. Categorical slot 8 (olive) has the weakest protan separation (6.8 against orange), so keep it last.

### Type

| Role | Font | Licence |
|---|---|---|
| Display + UI | Geist (variable; display 600, tracking -0.045em) | SIL OFL 1.1 |
| Code, SQL, figures | Geist Mono | SIL OFL 1.1 |

Scale (perfect fourth, 16 px body): display 67 · h1 37 · h2 28 · h3 21 · body 16 · small 14 · caption 12 px. Line height 1.55.

### Radius, elevation, motion

- Radius: sm 6 · md 10 · lg 16 · xl 24 px. Cards use xl.
- Elevation: layered with a tinted glow on the largest step. Light: `sm 0 1px 2px rgba(20,16,60,.06)`, `md 0 4px 12px -4px rgba(20,16,60,.12) + 0 1px 3px .06`, `lg 0 28px 56px -20px rgba(60,30,180,.30)`. Dark: `lg` glows violet at 0.35.
- Motion: fast 120 · base 220 · slow 420 ms, easing `cubic-bezier(0.16, 1, 0.3, 1)` (expo-out), plus an emphasis curve `cubic-bezier(0.34, 1.56, 0.64, 1)` with slight overshoot for press and hover. MagicUI-style effects would only appear on the marketing site.
- Reduced motion: no overshoot, no entrance rise, no flow, transitions about 0 ms. The glow is static, so it stays.

### Mapping

- **Lineage graph:** pill nodes with vivid type dots. It looks striking in a demo, but pills waste horizontal space on long `schema.object` names, and the rounded, glowing look adds noise in very large graphs.
- **Embed SDK neutral default:** this needs the most toning down. The violet and lime are a strong brand and would fight a customer's theme. A neutral default would drop the glow and use radius 10 and a grey primary.
- **Atlas basemap:** violet-tinted water and a violet sequential ramp. It looks modern, but violet on property maps reads less "real-world" than blue or teal, and the vivid ramp competes with labels.

---

## Comparison

| | Schematic | Cartograph | Prism |
|---|---|---|---|
| Personality | Precise, technical, calm | Editorial, warm, trustworthy | Bold, kinetic, presentation-grade |
| Best-fit product | Lineage, Embed console, docs | Atlas, marketing site | Marketing site, Embed demos |
| Weakest fit | Atlas marketing (can feel cold) | Lineage CLI render, Embed SDK default | Embed SDK default, large Lineage graphs |
| Fonts (all OFL 1.1) | IBM Plex Sans + Plex Mono (2 families) | Newsreader + Public Sans + JetBrains Mono (3) | Geist + Geist Mono (2) |
| Density | High (15 px UI body, 4 px radius) | Medium (16 px, 8 to 12 px radius) | Low to medium (16 px, 10 to 24 px radius) |
| Lowest text contrast (any pair, both modes) | 5.02 | 5.30 | 5.12 |
| Categorical worst CVD ΔE00, all 8 (light / dark) | 11.0 / 14.8 | 8.4 / 11.3 | 6.8 / 9.9 |
| Embed SDK neutral default effort | Low (already neutral) | High (needs a second, cool look) | Medium to high (drop glow and violet) |
| Motion cost / risk | Lowest | Low | Highest (needs most reduced-motion care) |
| Dark mode | First-class (developer audience) | Good, warm ink | Very good, high drama |

## Recommendation

> **Recommendation only. The user chooses.**
>
> **Schematic** as the base system for every surface. It fits the two products that ship most UI (Lineage and Embed). Its neutrals can serve as the Embed SDK default with almost no change, which protects customer theming and the bundle budget (system fonts in the SDK). It has the best measured CVD separation of the three categorical palettes and the smallest motion surface for `prefers-reduced-motion`.
>
> If Atlas and the marketing site need more warmth, one option is to borrow **Cartograph's** basemap treatment (warm land, contour backdrop) and **Newsreader** for marketing headlines only, while keeping Schematic's tokens for all UI. That keeps one system with one editorial accent. Prism is the right pick only if the priority is a high-energy marketing launch over console and SDK neutrality.

After the pick (step 4): record the decision in the `ui-redesign` spec, move the chosen tokens into `packages/ui` (CSS variables + Tailwind v4 preset, light/dark through a class plus `prefers-color-scheme`), align `packages/charts/src/theme.ts` and the Atlas MapLibre style, and delete `apps/web/app/design-preview/`.
