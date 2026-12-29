# Sitemap Findings (inline, orchestrator)

Evidence: raw/sitemap-discovery.json, raw/crawl-summary.json, `curl https://www.usenoesis.dev/sitemap.xml`.

- **What works:** One valid `urlset` at /sitemap.xml (200), declared in robots.txt. 23 URLs = 23 crawled pages; every crawled page is listed and every listed URL returns 200 (via redirect). No orphan pages found. Generated from the MDX registry (`apps/main-site/app/sitemap.ts`), so new products appear automatically.
- **High — Wrong host in every `<loc>`.** All 23 URLs use `https://usenoesis.dev/...`, which 308-redirects to `https://www.usenoesis.dev/...`. Sitemap URLs should be final, indexable, canonical URLs. The robots.txt `Sitemap:` line also points to the apex (flagged `cross_host`). Fixed automatically once the canonical host is unified (see technical finding).
- **Medium — No `<lastmod>`.** Google uses lastmod when it is consistently accurate; without it, recrawl of changed product pages relies on discovery. Add lastmod from content file mtime / changelog date.
- **Low — No image or case-study sub-entries.** `/case-study` is a single URL; when case studies become individual pages, they need to enter the registry so they appear here.
- **Info:** priority/changefreq absent — correct, Google ignores both (the legacy strategy doc's priority hierarchy is not worth copying).

Score input: Sitemap health 65/100 (structure good, host wrong, no lastmod).
