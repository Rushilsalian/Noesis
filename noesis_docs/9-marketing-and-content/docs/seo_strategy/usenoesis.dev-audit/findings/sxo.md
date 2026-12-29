# SXO Findings: usenoesis.dev (products + pricing)

SXO Gap Score (avg of 4 focus pages): **~41/100**

## PRIMARY FINDING: Page-type mismatch
| Page | Likely query | SERP dominant type (confidence) | Target type | Severity |
|---|---|---|---|---|
| /products/lineage | sql server column lineage tool | Mixed: docs/PyPI/GitHub tool pages + vendor product pages + listicles (~60%, tool/docs) | Product page (SoftwareApplication) | MEDIUM (type ok; lacks docs depth, install, comparison) |
| /products/embed | embedded analytics for saas | Informational guides / vendor "for SaaS" landing pages with build-vs-buy (~70% guide/vendor-LP) | Short product page (~400w) | HIGH |
| /products/atlas | real estate price trends map india | Data reports/PDFs (RBI, NHB, CREDAI, Statista, GlobalPropertyGuide) + portals (~80% data/report) | Product page, no live map or data | CRITICAL |
| /pricing | brand/transactional | Pricing page | Pricing page | ALIGNED (thin, no Product/Offer schema) |

## SERP Features & Question Signals
| Feature | Observed | Note |
|---|---|---|
| AI Overview | Likely for "embedded analytics" and lineage definitions | not verifiable via WebSearch |
| Featured snippet | Likely definition ("What is embedded analytics") | inferred |
| PAA | Hidden in WebSearch | fallback below |
| Video/Image | Not observed | |
| Local pack | None | |
| Discussions/Forums | Microsoft Q&A "Column Lineage in SQL" | |
| Related searches | Not exposed | |

Question-mining fallback (live Google PAA box hidden in WebSearch), inferred from result titles: How to get column-level lineage in SQL Server? Build vs buy embedded analytics? How to isolate tenant data in embedded dashboards (row-level security)? Embedded analytics pricing? Are house prices rising in India city-wise? Best open-source SQL lineage tool?

SERP top results analyzed: lineage 8 (InfoTracker/PyPI, Dataedo, SQLLineage, lineagex, Purview, DataHub, Secoda, SQLServerCentral), embed 8 (Zoho, ThoughtSpot, Metabase, Sisense, Holistics, GoodData, Reveal, AWS), atlas 8 (GlobalPropertyGuide, RBI, Statista, NoBroker, NHB, CREDAI, Housing.com).

## User stories
1. Data engineer (consideration): "I inherited a legacy SQL Server and need column-level lineage from stored procedures without sending data out." Signal: InfoTracker/Dataedo cite column-level + stored procs. Gap: page says tables/procs, no column-level claim, no sample output.
2. Data engineer (decision): "I want pip install and a demo graph in 5 minutes." Signal: PyPI/GitHub dominate. Gap: no install snippet/screenshot visible (0 images).
3. SaaS founder/PM (consideration): "Build vs buy, and how is tenant isolation guaranteed?" Signal: Zoho build-vs-buy, row-level security themes. Gap: no comparison or security section depth.
4. SaaS founder (decision): "What does it cost and which SDK/embedding method (iframe, web component)?" Signal: SERP lists iframe/web-component/API. Gap: pricing page lacks Embed-specific table/schema.
5. Property buyer/investor (awareness): "Show price trends by city/locality on a map." Signal: reports from RBI/NHB/CREDAI/Statista. Gap: product page has no data, no city pages, no map.

## Gap analysis (avg per focus page; 100 pts)
| Dimension | Score | Evidence |
|---|---|---|
| Page type | 9/15 | Product pages OK for lineage/pricing; Atlas wrong type |
| Content depth | 5/15 | 376-478 words; no FAQ, comparison, how-it-works |
| UX signals | 7/15 | Clear H1s; no demo/screenshots, CTAs unverified |
| Schema | 7/15 | SoftwareApplication on 3 products; no Product/Offer, FAQ, BreadcrumbList |
| Media | 1/15 | 0 images on all focus pages |
| Authority | 5/15 | New domain, no case studies/reviews/backlinks seen; GitHub/PyPI links unverified |
| Freshness | 7/10 | Changelog exists; no dated content |
Total ~41/100. Also: canonical points to apex while crawl host is www (23 orphan apex URLs); titles short with redundant "| Noesis" ("Lineage by Noesis | Noesis"); meta descriptions 45-85 chars; duplicate H1 home/about.

## Personas (Relevance/Clarity/Trust/Action, 25 each)
| Persona | R | Cl | T | A | Total | Improvement |
|---|---|---|---|---|---|---|
| Data engineer | 18 | 17 | 11 | 12 | 58 | Add pip/uv install block, sample column-lineage output, supported T-SQL constructs, GitHub/PyPI links, "never uploads" statement |
| SaaS founder/PM | 14 | 13 | 9 | 10 | 46 | Add build-vs-buy, tenant isolation diagram, SDK code, pricing table for Embed |
| Property buyer/investor | 7 | 10 | 6 | 5 | 28 | Publish city/locality price-trend pages with real data, map screenshot, source and licence citations |
| Platform/DevOps lead (security) | 12 | 11 | 8 | 8 | 39 | Security/read-only DB page, data handling docs |
| Indie dev/price-sensitive buyer | 14 | 15 | 10 | 12 | 51 | INR pricing clear; add FAQ on UPI billing, free tier |
Weakest first: property buyer, security lead, SaaS PM.

## Recommendations (priority)
1. Atlas: create indexable data pages (e.g. /atlas/trends/{city}) answering the report-type intent; keep product page as secondary. CRITICAL.
2. Embed: build "embedded analytics for SaaS" guide + comparison/build-vs-buy; add FAQ.
3. Lineage: docs-style page/blog "column-level lineage for SQL Server", install snippet, screenshots, GitHub/PyPI link.
4. Add screenshots/video with alt text on all products; expand to 800+ words.
5. Schema: FAQPage, BreadcrumbList, Product/Offer on pricing; /seo schema.
6. Fix canonical host consistency (apex vs www); shorten titles to "Lineage by Noesis: SQL Server column lineage CLI".
Cross-skill: /seo content (E-E-A-T), /seo schema, /seo page.

## Limitations
Single WebSearch per query; no live PAA/AIO/SERP features; no volume/difficulty data (keyword-discovery is unmeasured); focus page HTML analyzed via crawl-summary only (not rendered visually); CTA/media details not verified; target queries are assumed, not GSC-derived; no wireframe requested.
