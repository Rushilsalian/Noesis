# Cluster / Keyword Findings: usenoesis.dev

Data source: unmeasured_discovery + 9 WebSearch queries (autocomplete not used). Volumes and difficulty are null (no measured tool); tiers are qualitative.

## Keyword Opportunity Table

| keyword | cluster | intent | est_difficulty | opportunity | action | target |
|---|---|---|---|---|---|---|
| sql server column level lineage | Data / Lineage | Commercial | medium | high | Rewrite H1/title around keyword; add comparison table vs Dataedo/InfoTracker/sqllineage | /products/lineage |
| sql server stored procedure lineage tool | Data / Lineage | Commercial | medium | high | New how-to spoke + CLI quickstart | /guides/sql-server-stored-procedure-lineage |
| open source data lineage tool sql server | Data / Lineage | Commercial | medium | high | Open-source page section + PyPI/GitHub backlinks | /open-source |
| sql server dependency analysis column level | Data / Lineage | Informational | low-medium | medium | How-to spoke: limits of sys.sql_expression_dependencies | /guides/sql-server-dependency-analysis |
| noesis-lineage pip install | Data / Lineage | Navigational | low | medium | Add install snippet and PyPI link on page | /products/lineage |
| embedded analytics for saas multi-tenant | Data / Embed | Commercial | high | medium | Reposition Embed page; target long-tail tenant-isolation variants first | /products/embed |
| multi tenant dashboard row level security embed token | Data / Embed | Informational | medium | high | How-to spoke on token-injected tenant filtering | /guides/multi-tenant-dashboards-embed-tokens |
| metabase embedding alternative | Data / Embed | Commercial | high | medium | Alternatives page with honest feature table | /compare/metabase-embedded-alternative |
| embedded analytics pricing inr small saas | Data / Embed | Commercial | low | high | Pricing-led landing section; INR UPI pricing is a differentiator | /pricing |
| real estate market map india | Geo / Atlas | Commercial | high | medium | Differentiate on project/supply map; add city landing pages | /products/atlas |
| property price trends by locality india map | Geo / Atlas | Informational | high | medium | City/locality trend pages with cited open data | /products/atlas |
| housing supply and price trends india city | Geo / Atlas | Informational | medium | high | Publish data-led quarterly insight posts | /guides/india-housing-supply-price-trends |
| openstreetmap data.gov.in real estate analysis | Geo / Atlas | Informational | low | medium | Methodology/data-sources page (already has attribution page) | /legal/atlas-data |
| versioned location data api | Geo / Terra | Commercial | medium | medium | Rewrite Terra page; add versioning/citation explainer | /products/terra |
| site selection scoring methodology location data | Geo / Terra | Informational | medium | medium | Methodology spoke with worked example | /guides/site-scoring-methodology |
| detect third party api breaking changes | Developer & AI / Patchwire | Commercial | low-medium | high | Strong target: lead with this on page and a how-to | /products/patchwire |
| automatic pull request api deprecation fix | Developer & AI / Patchwire | Commercial | low | high | Use-case spoke with a real example PR | /guides/automate-api-deprecation-fixes |
| shared ai agent session team | Developer & AI / Tandem | Commercial | medium | medium | Lead with watch/steer/hand-off; compare with Warp session sharing | /products/tandem |
| claude code live collaboration share session | Developer & AI / Tandem | Informational | low | high | Spoke on multiplayer agent workflows | /guides/multiplayer-ai-agent-sessions |
| host small internal app with login and database | Cloud / Nook | Commercial | medium | high | Rewrite Nook page around this use case | /products/nook |
| heroku alternative small app | Cloud / Nook | Commercial | high | low-medium | Defer; publish only after Nook ships GA | /compare/heroku-alternative-small-apps |
| noesis product studio software | Brand | Navigational | low | medium | Homepage: add studio/product-list title and Organization sameAs | / |
| noesis lineage embed atlas | Brand | Navigational | low | medium | Strengthen products hub internal links | /products |

All rows: search_volume null, difficulty_score null, current_position null.

## PAA / Questions (question-mining fallback)

| question | intent | funnel | source_type | target | format |
|---|---|---|---|---|---|
| How do I get column-level lineage in SQL Server? | Informational | awareness | autocomplete_or_forum | /guides/sql-server-column-lineage | how-to |
| Does SQL Server have built-in data lineage? | Informational | awareness | inferred_question | /guides/sql-server-dependency-analysis | explainer |
| Can sqllineage parse T-SQL stored procedures? | Informational | consideration | inferred_question | /compare/lineage-tools | comparison |
| What is the difference between table-level and column-level lineage? | Informational | awareness | inferred_question | /guides/table-vs-column-lineage | explainer |
| How do you isolate tenant data in embedded dashboards? | Informational | consideration | autocomplete_or_forum | /guides/multi-tenant-dashboards-embed-tokens | how-to |
| Is Metabase embedding free for multi-tenant SaaS? | Commercial | consideration | inferred_question | /compare/metabase-embedded-alternative | comparison |
| How much does embedded analytics cost? | Commercial | decision | inferred_question | /pricing | pricing |
| Which areas in India have rising property prices and supply? | Informational | awareness | inferred_question | /guides/india-housing-supply-price-trends | data article |
| Where does Atlas get its data? | Informational | consideration | inferred_question | /legal/atlas-data | methodology |
| How are site scores calculated and versioned? | Informational | consideration | inferred_question | /guides/site-scoring-methodology | methodology |
| How do I know when a third-party API changes? | Informational | awareness | autocomplete_or_forum | /guides/automate-api-deprecation-fixes | how-to |
| Can AI agents open pull requests for API migrations? | Informational | consideration | inferred_question | /guides/automate-api-deprecation-fixes | how-to |
| Can multiple people watch and steer the same AI agent session? | Informational | consideration | autocomplete_or_forum | /guides/multiplayer-ai-agent-sessions | explainer |
| Where can I host a small app with login and a database? | Commercial | consideration | autocomplete_or_forum | /products/nook | landing + FAQ |

## Competitor Snapshots

### Lineage
Selection: Organic results for SQL Server column-level lineage queries

- Dataedo (docs.dataedo.com / dataedo.com/kb) (commercial): Ranks on SQL Server lineage docs and KB; parses stored procedures; strong explainer content; not open source
- InfoTracker (PyPI) (open source): Python CLI, MS SQL first, column-level, OpenLineage output; closest direct rival
- dbt docs / OpenMetadata / sqllineage (open source / platform): dbt column lineage is model-SQL only, no joins/filters; sqllineage lacks wildcard expansion without metadata; SQL Server support unverified
- landing_pages: Rivals have dedicated SQL Server doc pages; Noesis has one product page
- depth: Rivals publish limitation and how-it-works content; Noesis ~417 words
- proof: No benchmarks, screenshots or case studies on product page; /case-study is 92 words
- schema: Noesis has SoftwareApplication; rivals mostly docs/none
- tools_assets: PyPI and GitHub listings are a rival strength; Noesis should link its own prominently
- pricing_clarity: Open source is a clear Noesis advantage vs Dataedo

### Embed
Selection: Organic results for multi-tenant embedded analytics and Metabase alternative queries

- Metabase (OSS/commercial): Product page claims same dashboards filtered per tenant; enterprise tier cited near $20k/yr by a rival blog
- Explo / Embeddable / Luzmo (commercial): Run many comparison and alternatives pages; own the 'metabase alternatives' SERP
- Cube (semantic layer): Free tier, developer-led; targets headless analytics
- landing_pages: Rivals have many comparison pages; Noesis none
- depth: Rivals publish tenant-isolation guides; Noesis has no guide
- proof: Rivals show customer logos and case studies; Noesis none yet
- schema: Noesis has SoftwareApplication
- tools_assets: Embed SDK is open source (noesis-embed), an asset to publish docs for
- pricing_clarity: Noesis INR UPI pricing is distinctive; rivals mostly contact sales

### Atlas
Selection: Organic results for India real-estate market and price-trend queries; portals named by the requester (99acres, MagicBricks, Housing.com) were not verified in the SERP sample

- Magicbricks PropIndex / Housing.com research (portal): Quarterly price and supply reports with huge domain authority
- JLL / Knight Frank India reports (consultancy): Authoritative PDFs ranking for supply/price trend queries
- NoBroker / PropTiger reports (portal): Gated yearly reports
- landing_pages: Portals have city and locality pages at scale; Atlas has one page
- depth: Reports are narrative; Atlas is interactive map (differentiator)
- proof: Reports cite named data; Atlas has open-data attribution page, a trust asset
- schema: Atlas has SoftwareApplication
- tools_assets: No public map preview indexable
- pricing_clarity: Not shown on product page

### Patchwire/Tandem/Nook (lighter snapshot)
Selection: Single exploratory query each

- Okapi, Versionly, APISentry (Patchwire rivals): Early-stage, low authority, winnable
- Warp Agent Session Sharing; team-coding (OSS) (Tandem rivals): Warp has mature docs; Claude Code/Cursor/Codex lack native live sharing
- Railway, Render, Appwrite, Coolify (Nook rivals): Listicle-dominated SERP; high difficulty for generic queries

## Content Gap Matrix

| topic | gap_type | funnel_stage | why_it_matters | recommended_format | priority | effort |
|---|---|---|---|---|---|---|
| SQL Server lineage how-to + limits (dynamic SQL, SELECT *) | content | awareness | Core Lineage demand; rivals own SERP with docs | how-to guide | high | M |
| Lineage vs Dataedo / InfoTracker / sqllineage / OpenMetadata | comparison | consideration | Captures evaluation traffic | comparison table page | high | M |
| Embed tenant-isolation / embed-token guide | content | consideration | Technical differentiator (server-injected tenant filter) | how-to guide | high | M |
| Embed vs Metabase / Explo / Embeddable alternatives | comparison | decision | Rivals dominate this SERP | comparison page | medium | M |
| Patchwire API-change detection use-case + example PR | content | consideration | Low-competition SERP, clear problem phrase | use-case page with demo | high | M |
| Tandem vs Warp session sharing; multiplayer agents | comparison | consideration | Fresh topic, forum demand | explainer + comparison | medium | M |
| Atlas city pages and quarterly India supply/price insight | content | awareness | Portals win generic; data-led pages are winnable | data articles + city landing | medium | H |
| Terra methodology (versioning, citation, scoring) | trust | consideration | Defensibility is the pitch; no evidence on site | methodology doc | medium | M |
| Nook small-app hosting use cases and pricing | content | consideration | Early access; capture waitlist intent | landing + FAQ | medium | L |
| Case studies thin (92 words) and families pages under 150 words | depth | all | Family hubs cannot act as pillars as is | expand to 1000+ words (coverage floor) | high | M |
| Product-level proof: screenshots, GitHub/PyPI links, demo | proof | decision | Zero proof signals in crawl | assets | high | L |
| Free tools: SQL dependency checker, lineage viewer demo | tool | awareness | Linkable assets | interactive tool | low | H |

## Hub and Spoke Plan

### Data: pillar 'data lineage and embedded analytics toolkit' (/families/data)
Pillar should be a real guide: when to use lineage vs embedded analytics; coverage floor 2500+ words
- Lineage: sql server column level lineage [product] /products/lineage; sql server stored procedure lineage [how-to] /guides/sql-server-stored-procedure-lineage; lineage vs dataedo infotracker sqllineage [comparison] /compare/lineage-tools; sql server dependency analysis [how-to] /guides/sql-server-dependency-analysis
- Embed: embedded analytics multi-tenant saas [product] /products/embed; multi-tenant dashboards embed tokens [how-to] /guides/multi-tenant-dashboards-embed-tokens; metabase embedding alternative [comparison] /compare/metabase-embedded-alternative; embedded analytics pricing inr [pricing] /pricing

### Geo: pillar 'india real estate market data and location intelligence' (/families/geo)
Explain Terra (data) powering Atlas (maps)
- Atlas: real estate market map india [product] /products/atlas; housing supply price trends india [data article] /guides/india-housing-supply-price-trends; atlas vs portal insights [comparison] /compare/atlas-vs-property-portals
- Terra: versioned location data api [product] /products/terra; site scoring methodology [how-to] /guides/site-scoring-methodology

### Developer & AI: pillar 'reliable ai-assisted development' (/families/developer-ai)
Frame API drift plus multi-person agent supervision
- Patchwire: detect third party api breaking changes [product] /products/patchwire; automate api deprecation fixes [how-to] /guides/automate-api-deprecation-fixes; patchwire vs okapi versionly [comparison] /compare/api-change-tools
- Tandem: shared ai agent session [product] /products/tandem; multiplayer ai agent sessions [how-to] /guides/multiplayer-ai-agent-sessions; tandem vs warp session sharing [comparison] /compare/warp-session-sharing

### Cloud: pillar 'hosting for small apps' (/families/cloud)
Single cluster; wait until Nook leaves early access before heavy comparison content
- Nook: host small internal app with login and database [product] /products/nook; deploy a small app in one command [how-to] /guides/deploy-small-app-one-command; nook vs railway render [comparison] /compare/nook-vs-railway-render

Linking: every spoke links to its pillar and back; product pages link to each other within a cluster; Terra and Atlas cross-link. Each spoke needs 3+ inbound links (pillar, sibling, /products). Word counts are coverage floors, not ranking targets. Pillar sizes (3-5 spokes) are smaller than the standard 2-4 posts per cluster in places because the product catalog is small.

## Focus Keyword per Page

| page | focus | secondary |
|---|---|---|
| / | noesis product studio software (brand) | noesis studio data geo developer cloud software |
| /products/lineage | sql server column level lineage | open source data lineage tool sql server |
| /products/embed | embedded analytics for saas multi-tenant | multi tenant dashboard embed |
| /products/atlas | real estate market map india | property price trends india map |
| /products/patchwire | detect third party api breaking changes | automatic pull request api deprecation fix |
| /products/nook | host small internal app with login and database | deploy small app one command |
| /products/tandem | shared ai agent session team | claude code live collaboration |
| /products/terra | versioned location data api | site scoring location data |

## Category Findings

- [high] canonical_host_mismatch: All page canonicals point to apex usenoesis.dev while the crawled and target host is www.usenoesis.dev; apex URLs appear as orphans. Pick one host and align canonical, sitemap, and redirects.
- [medium] weak_titles: Product titles are 'Atlas by Noesis | Noesis' (brand repeated, no keyword). Move focus keywords into titles and H1s.
- [low] duplicate_h1: Homepage and /about share H1 'Clarity, built.'
- [medium] schema_gap: Nook, Patchwire, Tandem and Terra pages have no SoftwareApplication schema, only Organization.
- [high] thin_hubs: 14 of 23 pages are under 300 words including all four family pages; they cannot serve as pillars yet.
- [low] cannibalization: No two planned pages share a primary keyword. Watch /pricing vs product pages for 'pricing' terms, and /open-source vs /products/lineage for open-source lineage queries; /open-source should link to the product page as canonical target for lineage keywords.
- [medium] brand_ambiguity: 'Noesis' is a common word; keep product-qualified brand terms ('Lineage by Noesis') and add Organization sameAs links.