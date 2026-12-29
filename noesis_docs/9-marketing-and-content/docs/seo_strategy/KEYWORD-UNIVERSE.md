# Noesis Keyword Universe

**Written:** 2026-12-09 · **Extends:** [`SEO-GEO-AEO-MASTER-PLAN.md`](SEO-GEO-AEO-MASTER-PLAN.md) §3 (focus map) and [`usenoesis.dev-audit/findings/cluster.md`](usenoesis.dev-audit/findings/cluster.md)

The master plan picks **one focus keyword per page**. This file lists **every phrase we want to be found for**: brand spellings, problem statements, solution terms, comparisons and questions. Each phrase is assigned to **exactly one owning page**.

Volumes are unmeasured. Re-rank this list at the 30-day recheck (2027-01-08) using GSC query data.

## How to use this file (rules)

1. **One phrase → one owner URL.** Other pages may mention the phrase, but they link to the owner using the phrase (or a close variant) as anchor text. They never target it in their title or H1. Two pages that target the same phrase compete with each other.
2. **Where each phrase goes on its owner page.** The primary phrase goes in the title, H1, the first 100 words, one H2, the meta description and inbound anchors. Secondary phrases go in H2s, body copy, image alt text and FAQ-style Q&A. Problem phrases go in the "Problem" section, written as the user would say it. Question phrases become H2s answered in 40–80 words.
3. **No stuffing.** No hidden text, keyword lists in footers, or `<meta name="keywords">` (Google ignores it; Bing treats it as a spam signal). Every phrase must sit in a sentence a human would write.
4. **Problem phrases outrank solution phrases in volume.** People search for the pain before they know a product category exists. Each product page opens with the problem in the searcher's words, then names the solution.
5. **Brand variants are captured by entity markup, not by repetition.** See §1.

Owner abbreviations: `P/x` = `/products/x`, `F/x` = `/families/x`, `G/x` = `/guides/x` (planned), `C/x` = `/compare/x` (planned), `app:` = `app.usenoesis.dev`.

---

## 1. Brand and navigational (all spellings)

"Noesis" alone is shared with Noesis Technologies, Noesis Solutions, noesis.pt and the philosophy term. We win brand searches by **disambiguating**, not by repeating the word. People reach us through these spellings:

| Phrase | Owner | How it's captured |
|---|---|---|
| noesis, noesis studio, noesis product studio, noesis software | `/` | Title, H1 area, Organization `name` + `disambiguatingDescription` |
| usenoesis, use noesis, usenoesis.dev, usenoesis dev, www.usenoesis.dev | `/` | Organization and WebSite `alternateName` (implemented in `components/seo.ts`), footer domain text, all off-site profiles use the same handle |
| noesis dev, noesis.dev (common mistyping of the domain) | `/` | `alternateName`. We do **not** own noesis.dev, so never claim it. |
| noesis app, noesis console, noesis login, noesis sign in | `app:/` (sign-in is noindex, so the console landing) | Keyword-anchored link from www header ("Sign in to the Noesis console") |
| noesis atlas, atlas noesis, atlas by noesis, atlas usenoesis | `P/atlas` (marketing), `atlas.` (app) | SoftwareApplication `alternateName` |
| noesis lineage, lineage by noesis, noesis-lineage, noesis lineage cli, pip install noesis-lineage, uvx noesis-lineage | `P/lineage` | `alternateName`, install snippet in body, PyPI/GitHub link |
| noesis embed, embed by noesis, noesis-embed, noesis embed sdk | `P/embed` | `alternateName`, npm package name in body |
| noesis terra, terra by noesis | `P/terra` | `alternateName` |
| noesis patchwire, patchwire, patchwire by noesis | `P/patchwire` | `alternateName` ("Patchwire" is close to unique, so expect to win it) |
| noesis tandem, tandem by noesis, tandem ai agents | `P/tandem` | `alternateName` |
| noesis nook, nook by noesis, nook hosting | `P/nook` | `alternateName` |
| noesis pricing, noesis plans, noesis upi | `/pricing` | Title |
| noesis github, noesis open source | `/open-source` | `sameAs` to GitHub; repo homepage set to www |
| noesis case study | `/case-study` | Title |
| noesis contact, noesis support | `/contact` | Title |
| clarity built, "clarity, built." | `/` | Tagline stays in visible copy |

Off-site (Q7 and S7 in ACTION-PLAN) carries as much brand weight as on-site work. GitHub, PyPI, npm, LinkedIn, X and Product Hunt must all say **"Noesis (usenoesis.dev)"** with the same one-liner. That consistency teaches Google and the AI assistants that "usenoesis" and "Noesis" are the same entity.

---

## 2. Data family

### Lineage by Noesis (`P/lineage`, Live)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | sql server column level lineage | `P/lineage` |
| Solution | sql server data lineage tool; open source data lineage tool sql server; sql server dependency mapping tool; stored procedure dependency viewer; sql server schema visualizer; database dependency graph sql server; t-sql lineage parser; postgres column lineage | `P/lineage` |
| Problem (searcher's words) | understand legacy stored procedures; what does this stored procedure do; which stored procedures use this table; find all procedures that write to a table; sql server find where column is used; impact of changing a column sql server; reverse engineer sql server database; document legacy sql server database; onboarding developers to legacy database | `P/lineage` (problem section), with deeper answers in `G/sql-server-stored-procedure-lineage` |
| Problem: cross-database | stored procedure references missing database; cross database dependency sql server; works in uat fails in production sql server | `/case-study` |
| How-to | how to get column level lineage in sql server; sql server stored procedure lineage | `G/sql-server-stored-procedure-lineage` |
| Explainer | sys.sql_expression_dependencies limitations; sql server dependency analysis column level; does sql server have built in data lineage | `G/sql-server-dependency-analysis` |
| Definition (AEO) | what is data lineage; table level vs column level lineage | `G/table-vs-column-lineage` |
| Comparison | dataedo alternative; infotracker vs; sqllineage t-sql; sqlglot lineage; openmetadata sql server lineage; free sql server documentation tool | `C/lineage-tools` |
| Open source | open source sql lineage cli; apache-2.0 lineage tool | `/open-source` (links to `P/lineage` as canonical target for lineage terms) |
| Audience | sql server migration audit tool; database consultant audit tool | `P/lineage` audience section |

### Embed by Noesis (`P/embed`, Live)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | embedded analytics for saas (multi-tenant) | `P/embed` |
| Solution | embedded dashboards; customer facing analytics; white label dashboards; in-app analytics; embed dashboard in react app; dashboard web component; multi tenant dashboard | `P/embed` |
| Problem | customers want dashboards in our product; build customer dashboards fast; how to show each customer only their data; embedded analytics too expensive; analytics for small saas | `P/embed` (problem section) |
| Security how-to | multi tenant dashboard row level security; embed token tenant isolation; prevent tenant data leak dashboard; signed embed token | `G/multi-tenant-dashboards-embed-tokens` |
| Comparison | metabase embedding alternative; metabase embedded pricing; explo alternative; embeddable alternative; luzmo alternative; cheap embedded analytics | `C/metabase-embedded-alternative` |
| Pricing | embedded analytics pricing inr; embedded analytics india; dashboards for indian saas; pay via upi saas | `/pricing` |
| Vertical (long tail) | dashboards for clinic software; school management software analytics; logistics saas customer dashboard; hr software reporting embed | `P/embed` audience section, later vertical guides if GSC shows impressions |
| Docs | noesis-embed sdk docs; embed dashboard api reference | `app:/docs/embed` |

**Data pillar `F/data`:** data lineage and embedded analytics; tools for understanding sql data; sql server tools for developers.

---

## 3. Geo family

### Atlas by Noesis (`P/atlas`, Live)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | real estate market map india | `P/atlas` |
| Solution | property market map; real estate supply map; new project launches map; property price trend map; real estate analytics india; real estate market intelligence india | `P/atlas` |
| Problem | where to launch next project; which micro market is oversupplied; land acquisition research india; property price data scattered; broker opinion vs data | `P/atlas` (problem section) |
| City (programmatic, S9) | mumbai property price trends map; mmr real estate supply; thane / navi mumbai / pune / bengaluru property price trends | city pages (≤ 10, licensed data only, rule 11) |
| Data article | housing supply and price trends india; quarterly real estate supply report | `G/india-housing-supply-price-trends` |
| Audience | real estate developer market research tool; lender project assessment tool; channel partner market data | `P/atlas` audience section |
| Trust | atlas data sources; openstreetmap real estate analysis; data.gov.in property data | `/legal/atlas-data` |
| Comparison | magicbricks propindex alternative; housing.com research alternative | `C/atlas-vs-property-portals` (low priority) |

### Terra by Noesis (`P/terra`, Early access)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | versioned location data api | `P/terra` |
| Solution | site scoring; location intelligence data; source cited location data; geospatial data api india | `P/terra` |
| Problem | location data with unknown licence; audit trail for valuation data; location intelligence too expensive; stale location datasets | `P/terra` |
| Methodology | site selection scoring methodology; how to score a site location | `G/site-scoring-methodology` |

**Geo pillar `F/geo`:** india real estate market data and location intelligence.

---

## 4. Developer & AI family

### Patchwire by Noesis (`P/patchwire`, Early access)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | detect third party api breaking changes | `P/patchwire` |
| Solution | api change monitoring; api changelog monitoring; api deprecation alerts; automated api migration; dependency update that fixes code | `P/patchwire` |
| Problem | third party api broke my app; stripe / twilio / openai api breaking change; api deprecated what do i do; dependabot doesn't fix breaking changes; renovate breaking change code fix; found out about api change from production errors | `P/patchwire` (problem section). Provider-specific variants later as guides if GSC shows impressions. |
| How-to | automatic pull request api deprecation fix; can ai open pull requests for api migrations; how do i know when a third party api changes | `G/automate-api-deprecation-fixes` |
| Comparison | dependabot alternative for breaking changes; okapi / versionly / apisentry alternative | `C/api-change-tools` |

### Tandem by Noesis (`P/tandem`, Early access)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | shared ai agent session | `P/tandem` |
| Solution | multiplayer ai coding agent; collaborative ai agent; team ai agent workspace; live agent session sharing; hand off ai agent task | `P/tandem` |
| Problem | share claude code session with team; watch teammate's ai agent; steer an ai agent mid task; pasting agent transcripts into slack; ai agents are single player | `P/tandem` (problem section) |
| How-to | claude code live collaboration; can multiple people steer one ai agent | `G/multiplayer-ai-agent-sessions` |
| Comparison | warp session sharing alternative | `C/warp-session-sharing` |

**Developer & AI pillar `F/developer-ai`:** api change automation and ai agent collaboration; reliable ai-assisted development.

---

## 5. Cloud family

### Nook by Noesis (`P/nook`, Early access)

| Type | Phrases | Owner |
|---|---|---|
| **Primary** | host small internal app with login and database | `P/nook` |
| Solution | hosting for small apps; hosting for internal tools; deploy app for 10 users; one command deploy with auth and database; client portal hosting | `P/nook` |
| Problem | where to host an app i built with ai; host a vibe coded app; per seat pricing too expensive for small team; too many services to deploy a small app; cheap hosting for internal tool | `P/nook` (problem section) |
| How-to | deploy a small app in one command | `G/deploy-small-app-one-command` |
| Comparison (hold until GA) | heroku alternative small app; railway / render alternative for internal tools | `C/nook-vs-railway-render` |

**Cloud pillar `F/cloud`:** small app hosting.

---

## 6. Cross-cutting (studio level)

| Phrases | Owner |
|---|---|
| product studio india; indie software studio; focused software tools | `/about` |
| all noesis products; data geo developer cloud tools | `/products` |
| saas pricing in inr; software paid via upi; free tier ₹0 | `/pricing` |
| open source developer tools sql | `/open-source` |

---

## 7. Implementation status

| Item | Status |
|---|---|
| Organization + WebSite `alternateName` (noesis / usenoesis / Use Noesis / usenoesis.dev) and `disambiguatingDescription` | **Implemented** in `apps/main-site/components/seo.ts` |
| SoftwareApplication `alternateName` per product (e.g. `noesis-lineage`, `Noesis Lineage`) and `publisher` → `#organization` | **Implemented** in `apps/main-site/components/seo.ts` |
| Keyword-led titles and descriptions | To do: ACTION-PLAN Q6 (`fixes/04`) |
| Problem sections rewritten in the searcher's words (§2–§5 "Problem" rows) | To do: ACTION-PLAN S1 |
| Guides and compare spokes | To do: ACTION-PLAN S3/S4, order in master plan §4 |
| Off-site brand consistency (GitHub, PyPI, npm, LinkedIn, X, Product Hunt) | To do: ACTION-PLAN Q7/S7 |
| Measure which phrases earn impressions, then prune or promote | Recheck on 2027-01-08 |
