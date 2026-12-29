# Full SEO / GEO / AEO Audit — usenoesis.dev

**Date:** 2026-12-09 · **URL:** https://www.usenoesis.dev/ · **Business type:** SaaS (multi-product software studio)

## 1. Executive Verdict

**SEO Health Score: 62 / 100.**

The site is technically clean: it is prerendered, uses HTTPS with HSTS preload, returns real 404s, and has unique titles. Google can crawl it easily. Search engines and AI answer engines have three reasons not to surface it yet:

1. Every SEO signal names a host that redirects.
2. The brand "Noesis" is shared with at least four other companies, and nothing on or off the site tells them apart.
3. Most pages are too thin and keyword-free to rank for anything except the brand.

**Single biggest lever:** move from *brand-led* to *problem-led* pages. Each product page should target one specific search query, answered in quotable blocks, and backed by entity markup and consistent off-site profiles.

**Top blockers:**

1. **Canonical host conflict.** Canonicals, the sitemap, `robots.txt`, og:url and JSON-LD all name `usenoesis.dev`. That host returns a 308 redirect to `www.usenoesis.dev`.
2. **No entity grounding.** Noesis appeared in 0 of 6 grounding queries. The results were namesakes: Noesis Technologies, Noesis Solutions and noesis.pt.
3. **Thin content with no named people.** 14 of 23 pages have under 300 words. A founder placeholder is live on /about. No author or team is named anywhere.

## 2. Coverage & Data Limitations

| Item | Value |
|---|---|
| Pages crawled | 23 / 23, complete, 0 errors |
| Sitemap URLs | 23 (all 200 after redirect) |
| Tools used | render_page, crawl_site, sitemap_discovery, transport_check, page_checks, content_quality, Lighthouse 13.5 (local lab), Common Crawl graph, WebSearch |
| Unavailable | **GSC, GA4, CrUX field data**, PSI (rate-limited), DataForSEO, Moz, Bing Webmaster |
| Consequences | Keyword volumes, rankings and traffic are **unmeasured**. CWV figures are lab-only. Backlinks show insufficient data. Assistant visibility is a WebSearch proxy. |

## 3. Weighted Score Breakdown

| Category | Weight | Score | Weighted | Takeaway |
|---|---|---|---|---|
| Technical SEO | 22% | 72 | 15.8 | Solid base. The host conflict is the one real defect. |
| Content Quality | 23% | 58 | 13.3 | Clean copy, but thin pages and no E-E-A-T |
| On-Page SEO | 20% | 66 | 13.2 | Titles and H1s are brand slogans, not queries |
| Schema | 10% | 38 | 3.8 | Minimal Organization only; 4 products have no schema |
| Performance (lab) | 10% | 72 | 7.2 | Home 63, Lineage 84, Pricing 87 (Lighthouse mobile) |
| AI Search Readiness | 10% | 51 | 5.1 | Crawlable, but ungrounded entity and no llms.txt |
| Images | 5% | 62 | 3.1 | No screenshots; inner pages lose og:image |
| **Total** | | | **61.6** | |

## 4. Keyword Opportunities & Questions

Source: WebSearch fallback. Volume and difficulty are unmeasured, so tiers are qualitative. The full 23-row table is in `findings/cluster.md`, and the per-page focus map is in `../SEO-GEO-AEO-MASTER-PLAN.md`.

| Keyword | Intent | Difficulty | Opportunity | Target |
|---|---|---|---|---|
| detect third party api breaking changes | Commercial | low-med | **High** | /products/patchwire |
| automatic pull request api deprecation fix | Commercial | low | **High** | /guides/automate-api-deprecation-fixes |
| claude code live collaboration share session | Info | low | **High** | /guides/multiplayer-ai-agent-sessions |
| sql server column level lineage | Commercial | med | **High** | /products/lineage |
| sql server stored procedure lineage tool | Commercial | med | **High** | /guides/sql-server-stored-procedure-lineage |
| open source data lineage tool sql server | Commercial | med | **High** | /open-source |
| multi tenant dashboard row level security embed token | Info | med | **High** | /guides/multi-tenant-dashboards-embed-tokens |
| embedded analytics pricing inr small saas | Commercial | low | **High** | /pricing |
| host small internal app with login and database | Commercial | med | **High** | /products/nook |
| housing supply and price trends india city | Info | med | **High** | /guides/india-housing-supply-price-trends |
| embedded analytics for saas multi-tenant | Commercial | high | Medium | /products/embed |
| real estate market map india | Commercial | high | Medium | /products/atlas |
| versioned location data api | Commercial | med | Medium | /products/terra |

The 14 questions found are all unanswered on the site today. Examples: *How do I get column-level lineage in SQL Server?*, *How do you isolate tenant data in embedded dashboards?*, *How do I know when a third-party API changes?*, *Can multiple people watch and steer the same AI agent session?* The full list is in `findings/cluster.md`.

## 5. Competitor Snapshot & Content Gaps

| Product | Who wins the SERP | How they win | Our angle |
|---|---|---|---|
| Lineage | Dataedo, InfoTracker (PyPI), sqllineage, DataHub docs | Docs and how-tos on stored-procedure parsing | Open-source, local-only, T-SQL stored-procedure depth, viewer |
| Embed | Metabase, Explo, Embeddable, Luzmo, Cube | "for SaaS" landing pages plus build-vs-buy guides | Token-injected tenant isolation, INR pricing for small SaaS |
| Atlas | Housing/MagicBricks research, JLL/Knight Frank PDFs | Data reports and locality pages | Interactive supply and price map (MMR, Bengaluru) with cited open data |
| Patchwire / Tandem | Early-stage tools; Warp for session sharing | Little | **Easiest SERPs on the site** |

**High-priority gaps:**
- A SQL Server lineage how-to with limits
- A Lineage comparison page
- An Embed tenant-isolation guide
- A Patchwire use-case page with an example PR
- Proof assets (screenshots, demo, GitHub/PyPI links)
- Expanding the family pages and case study into pillars

## 6. AI / Agentic Readiness & Entity Grounding

**Crawlers:** all AI search and training bots are allowed. Pages are server-rendered. The agent-UX heuristic scored 100/100. `/llms.txt`, Markdown delivery and Content-Signal are missing. The Lighthouse agentic fraction is unavailable because PSI returned 429.

**Search & Entity Grounding Check (WebSearch Proxy).** Tested 2026-12-09, recheck 2027-01-08. Results are directional only.

| Query | Type | Appeared | Sources cited instead |
|---|---|---|---|
| "Noesis" "Lineage by Noesis" | Brand | No | Noesis (software) wiki, noesis.pt, Siemens Noesis Solutions |
| Noesis studio usenoesis.dev | Brand | No | noesisengine.com, cal.com/noesisstudio, noesis.co.nl |
| open source SQL Server lineage CLI column-level lineage viewer | Category | No | InfoTracker, lineagex, flowscope-cli |
| multi-tenant embedded dashboards for SaaS tool | Category | No | Metabase, AWS, Sisense |
| how to map SQL Server stored procedure lineage with sqlglot | Use-case | No | DataHub docs, sql-code-graph, dpriver |
| Atlas by Noesis real estate market maps | Brand | No | atlas.co, other Atlas products |

**Off-site entity consistency:**

| Profile | State | Fix |
|---|---|---|
| GitHub `Rushilsalian/Noesis` | Homepage is stale (`noesis-nextjs-host.vercel.app`). The description is empty, and GitHub detects no license even though the site claims Apache-2.0. It is a personal account. | Set the website, description and topics. Add a LICENSE. Consider a `usenoesis` org. |
| PyPI `noesis-lineage` | Unverified (bot challenge) | Confirm it is published. Set `project_urls`. |
| LinkedIn / X / Product Hunt / Crunchbase | None found | Create matching profiles with the same one-line description |

## 7. Top 5 Copy-Paste Fixes

1. **Host:** in `apps/main-site/lib/site-config.ts:4`, set `DEFAULT_SITE_URL = 'https://www.usenoesis.dev'`. Set the Vercel env `NEXT_PUBLIC_SITE_URL` to the same value and update `app/robots-sitemap.test.ts`.
2. **Entity graph:** deploy `fixes/01-organization-schema.jsonld` and `fixes/02-software-schema.jsonld`. These add Organization, WebSite, SoftwareApplication and BreadcrumbList, linked by `@id`.
3. **Titles:** apply `fixes/04-titles-and-descriptions.csv`, aligned to the focus-keyword map.
4. **/about:** remove the "Founder note — awaiting final text" placeholder (`app/about/page.tsx:62-68`) and give the page its own H1.
5. **AI discovery:** add `fixes/03-llms.txt` as `public/llms.txt`. Fix the GitHub homepage and LICENSE as described in `fixes/05-copy-and-offsite.md`.

## 8. Category Findings

**Technical (72):**
- High: host conflict (see §7.1).
- Medium: no sitemap `lastmod`. CSP is only `frame-ancestors`.
- Low: two-hop redirect from http apex to https apex to www.
- Pass: TLS 1.3, HSTS preload on www, prerendered pages, real 404, non-production deployments disallowed.

**Content (58):**
- High: founder placeholder. No named people or bylines. 14 of 23 pages under 300 words (family pages 90–133, case study 92, contact 65).
- Strength: concise, specific copy with consistent prices and statuses.

**On-Page (66):**
- Titles like "Atlas by Noesis | Noesis" and "Data family | Noesis" carry no query terms.
- Family-page meta descriptions are only 30–45 characters.
- / and /about share the same H1.

**Schema (38):**
- Organization has only name, url and description. There is no WebSite, logo or sameAs.
- Patchwire, Terra, Tandem and Nook have no SoftwareApplication. No product has an Offer.

**Performance (72, lab):**
- 61% of the 258 KB home HTML is inline RSC payload. Lighthouse mobile scores 63 on the home page.
- HTML is served with `max-age=0`.
- Functions run in `syd1` while the edge is `bom1`. Confirm the database region before moving.

**Images (62):**
- There are no `<img>` elements and no product screenshots.
- `/products` and `/pricing` lose og:image because the `pageMetadata()` openGraph override in `components/seo.ts` replaces it.
- CTAs are 40px tall: WCAG-compliant, but below the 48px mobile comfort size.

**AI Search (51):** covered in §6.

**Supplementary:**
- **Backlinks:** the domain is absent from the Common Crawl graph, so authority is effectively zero and acquisition is the priority. See `findings/backlinks.md`.
- **SXO (gap 41/100):** there is a critical page-type mismatch on Atlas. The SERP shows data reports and locality pages, while ours is a product brochure.
- **Visual:** see `findings/visual.md` and `screenshots/`.

**Integrity:** no hidden text, cloaking or AI-directive text was found.

**Note on `seo_strategy_legacy.md`:** that document describes a different site, the Adnan Mangaonkar portfolio. Its sound practices (metadata API, canonicals, sitemap, OG, robots, llms.txt, per-slug `generateMetadata`, JSON-LD, `afterInteractive` analytics) are folded into the master plan. Two items are not carried over:
- Its sitemap priority and changefreq values, which Google ignores.
- Its GA ID, which belongs to that site. Noesis needs its own property.
