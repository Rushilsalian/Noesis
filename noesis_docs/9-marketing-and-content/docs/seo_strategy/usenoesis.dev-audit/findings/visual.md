# Visual findings - usenoesis.dev (2026-12-09)
Screenshots: screenshots/home_{desktop,mobile}.png, pricing_{desktop,mobile}.png (/products capture was overwritten by naming collision; not retained).
## Above the fold
- Home: H1 "Clarity, built." visible; subhead explains studio + data/places/code/cloud. CTAs "Explore all 7 products" (primary) and "Open console" visible on desktop and mobile. Product mock (lineage graph, inline) begins at fold.
- Value prop is brand-led, not outcome-led: no concrete product/benefit in H1. "Open console" competes with a visitor-oriented CTA.
## Mobile
- Viewport meta correct; hamburger nav, no horizontal scroll observed; text large and readable. CTAs ~40px tall CSS (80px at 2x), above 24px AA minimum, slightly under 48px guideline. Theme toggle + hamburger in header are adjacent; verify spacing.
## Images
- 0 <img> by design: visuals are inline SVG (67 on home) and CSS gradient background. No alt text issue for SVG, but verify decorative SVGs have aria-hidden and the product mock has an accessible name. No image-search/rich-result surface; no real product screenshots.
- Favicon (ico, svg), apple-touch-icon 180 present.
## OG image
- Home: og:image + twitter:image (1200x630 PNG, 61 KB, alt set) present, 200 OK. URL uses apex usenoesis.dev which 308-redirects to www; use www canonical host.
- /products and /pricing: NO og:image/twitter:image (likely page-level openGraph override dropping images). Fix.
## Score: Images 62/100
