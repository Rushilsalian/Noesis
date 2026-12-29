# Performance findings (LAB ONLY, no CrUX/PSI field data available)

Method: local Lighthouse 13.5.0 (mobile, via guarded wrapper), curl TTFB/size, static HTML inspection of raw/homepage.json. PSI keyless quota was exhausted; the wrapper's text output exposed only category scores (no LCP/INP/CLS values). INP cannot be measured in lab; Total Blocking Time is the proxy. CWV pass/fail is NOT assessable without field data.

| Page | Lighthouse perf (mobile, lab) |
|---|---|
| / | 63 |
| /products/lineage | 84 |
| /pricing | 87 |

TTFB (curl, from tester, CDN HIT bom1): ~0.11s on all three (good, under 0.8s). Compressed HTML: 33 KB for 258 KB raw (compression works). HTTP/1.1 seen by curl (browsers likely get h2/h3).

## Bottlenecks
1. Homepage HTML 258 KB raw; ~157 KB (61%) is inline script (17 inline scripts, RSC flight data via self.__next_f). Inflates parse, hydration and TBT/INP risk. Likely cause of the 63 score.
2. ~1,005 elements and 67 inline SVGs on homepage; DOM is under the 1,500 guidance but SVG icons are repeated inline.
3. 8 async chunk scripts plus turbopack runtime plus a noModule script; hydration cost on a mostly static marketing page.
4. Cache-Control public, max-age=0, must-revalidate with ETag: edge HIT but browsers always revalidate (repeat visits cost a round trip).
5. Vercel function region syd1 vs edge bom1: static prerender HIT hides it, but cache misses/ISR revalidation and any dynamic route (waitlist API, forms) pay India-Sydney latency (~150 ms+ RTT). Move functions to bom1 if audience is India.
6. Fonts: 2 woff2 preloaded (good). Verify font-display and size-adjust fallback to avoid CLS; not verified in lab.
7. No images (0 img tags): LCP is text; hero likely text, so LCP risk is render delay from CSS/JS, not image.
8. Canonical on homepage is https://usenoesis.dev (non-www) while serving www: not perf, flag to SEO agent.

## Recommendations (by impact)
1. Cut homepage flight payload: find which client component/data (chart sample data, product registry) is serialized into props; convert to server components, pass only needed fields. Target HTML under 100 KB raw. High impact on TBT/INP and score.
2. Lazy-load below-the-fold client components (charts) with next/dynamic and intersection-based mounting.
3. Sprite or share repeated SVG icons; reduce DOM.
4. Set functions region to bom1 (vercel.json regions) if traffic is India-centric.
5. Optionally add longer s-maxage/stale-while-revalidate; keep immutable assets (already /_next/static/immutable).
6. Get a Google API key to collect CrUX/PSI field data, then re-assess LCP/INP/CLS at p75.

Score rationale: weighted lab average 63/84/87 with homepage weighted heaviest, good TTFB, no field data.
Performance score: 72/100 (lab-based, provisional).
