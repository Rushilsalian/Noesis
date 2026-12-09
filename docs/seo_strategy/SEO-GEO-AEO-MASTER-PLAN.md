# Noesis SEO + GEO + AEO Master Plan

**Properties:** three hosts, one brand (see §0) · **Primary/canonical host:** `https://www.usenoesis.dev` (`apps/main-site`) · **Written:** 2026-12-09
**Evidence base:** [`usenoesis.dev-audit/FULL-AUDIT-REPORT.md`](usenoesis.dev-audit/FULL-AUDIT-REPORT.md) (Health 62/100) · **Execution tracker:** [`usenoesis.dev-audit/ACTION-PLAN.md`](usenoesis.dev-audit/ACTION-PLAN.md) · **Fix kit:** [`usenoesis.dev-audit/fixes/`](usenoesis.dev-audit/fixes/)
**Supersedes:** `seo_strategy_legacy.md`, which describes a different site (the Adnan Mangaonkar portfolio). Its useful practices are folded in below.

---

## 0. Property map (three hosts, one entity)

| Host | App / Vercel project | Role | Indexable? | SEO job |
|---|---|---|---|---|
| `https://www.usenoesis.dev` | `apps/main-site` / `noesis-site` | **Primary domain.** All brand, product, comparison and guide pages | Yes, everything except nothing | Rank for every focus keyword in §3. Owns the entity (Organization graph, llms.txt). |
| `https://app.usenoesis.dev` | `apps/web` / `noesis-web` | Console (Embed), Lineage viewer, **docs** (`/docs/embed/*`, `/docs/lineage`, `/docs/atlas`) | Docs and `/lineage` only | Docs rank for "how do I…" and API-reference queries and feed the guides on www. Console, admin, auth, CLI and API are never indexed. |
| `https://atlas.usenoesis.dev` | `apps/atlas` / `noesis-atlas` | Atlas map app | Landing `/` only (`/map` requires sign-in) | Conversion destination. Ranking for Atlas keywords is done by `www/products/atlas` and the city pages (S9), which link into the app. |

**Rules for the three hosts**
1. **One page, one host.** Marketing content lives only on www. The app-host `/case-study` and `/contact` copies carry `rel=canonical` to the www versions (done in code). Never copy a guide onto app or atlas; link to it.
2. **Docs stay on app.** They are product documentation tied to the console. Link them from the product pages and guides on www with keyword anchors, and link back to the product pages from the docs footer.
3. **Entity unification:** every Organization / SoftwareApplication node on all three hosts uses the same `@id` (`https://www.usenoesis.dev/#organization`), so the three hosts resolve to one entity. App and atlas pages reference it as `publisher`.
4. **Each host serves its own `robots.txt` and `sitemap.xml`** (now implemented). Production only. Previews and development disallow everything.
5. **Private areas are never crawled or indexed:** `/app/`, `/admin/`, `/api/` are disallowed. `/sign-in`, `/auth/*` and `/cli/*` carry `X-Robots-Tag: noindex, nofollow`. Shared lineage reports (`/lineage/s/*`) keep their existing `noindex` header and are deliberately not disallowed, so crawlers can see it.
6. **Measurement spans all three hosts** (§7): one GA4 property with three web streams (or one stream with cross-domain linking), and one GSC **Domain** property.
7. **Cross-host links use keyword anchors** ("SQL Server column-level lineage viewer", not "Open console"). Product pages on www link to the app hosts. App and atlas pages link back to the www product page.

## 1. Strategy in one paragraph

"Noesis" alone is unwinnable. It is a dictionary word shared with Noesis Technologies, Noesis Solutions, noesis.pt and others. So we stop competing on the studio name and compete on **seven specific problems**, one per product, each with a page that answers the problem better than anything else indexed. The brand then grows as a by-product: every page carries the "<Product> by Noesis" name and a linked entity graph, so search engines and AI assistants learn which Noesis we are.

Order of attack, from easiest SERP to hardest:

1. **Patchwire**
2. **Tandem**
3. **Lineage**
4. **Nook**
5. **Terra**
6. **Embed**
7. **Atlas**

## 2. Goals & KPIs (measured once tags are installed)

| Horizon | KPI | Target |
|---|---|---|
| 30 days (2027-01-08) | Indexed URLs with www canonical | 100% |
| 30 days | Grounding queries citing usenoesis.dev | ≥ 2 / 6 |
| 60 days | Focus keywords with GSC impressions | ≥ 12 |
| 90 days | Non-brand organic clicks / month | Baseline + set target from GSC data at day 30 |
| 90 days | Referring domains (Bing WMT / Moz) | ≥ 20 |
| 90 days | Focus keywords in top 10 | ≥ 4 (Patchwire, Tandem, Lineage long-tails first) |
| Ongoing | AI-referrer sessions (chatgpt.com, perplexity.ai, claude.ai, gemini, copilot) | Tracked monthly, trending up |
| Ongoing | Conversion: product CTA clicks → console / atlas / waitlist | Tracked per product page |

Volumes are not yet measured. Revisit every target at day 30 using GSC query data, and promote the keywords that actually earn impressions.

## 3. Focused keyword map (one page = one primary intent)

| Page | Primary focus keyword | Secondary / supporting | Title (≤ 60 chars incl. " \| Noesis") | H1 |
|---|---|---|---|---|
| `/` | noesis product studio (brand) | lineage embed atlas noesis | `Noesis — Focused software for data, geo, code & cloud` | Keep "Clarity, built." visually, but add a sub-H1 line naming the 7 products |
| `/products/patchwire` | **detect third party api breaking changes** | automatic pull request api deprecation fix; api changelog monitoring | `Detect Third-Party API Breaking Changes — Patchwire` | Detect third-party API breaking changes and get a verified PR |
| `/products/tandem` | **shared ai agent session** | claude code live collaboration; multiplayer coding agent | `Shared Live AI Agent Sessions for Teams — Tandem` | Shared, live AI agent sessions your whole team can steer |
| `/products/lineage` | **sql server column level lineage** | sql server stored procedure lineage; open source data lineage tool | `Open-Source SQL Server Column Lineage — Lineage` | Open-source column-level lineage for SQL Server and Postgres |
| `/products/nook` | **host small internal app with login and database** | deploy small app; hosting for small teams | `Hosting for Small Internal Apps (1–10 Users) — Nook` | Hosting for small apps with 1–10 users |
| `/products/terra` | **versioned location data api** | site scoring; location intelligence data | `Versioned Location Data & Site Scoring — Terra` | Versioned location data and site scoring |
| `/products/embed` | **embedded analytics for saas (multi-tenant)** | multi tenant dashboard embed; embed token tenant isolation | `Multi-Tenant Embedded Analytics for SaaS — Embed` | Embedded dashboards for SaaS, isolated per tenant |
| `/products/atlas` | **real estate market map india** | property price trends map Mumbai / Bengaluru | `Real Estate Market Maps: Mumbai & Bengaluru — Atlas` | Real-estate market maps and trends for MMR and Bengaluru |
| `/open-source` | open source data lineage tool sql server | sqlglot lineage | `Open Source: Lineage CLI for SQL Server & Postgres` | Open source at Noesis |
| `/pricing` | embedded analytics pricing inr | real estate data pricing india | `Pricing in INR — Embed, Atlas & Suite Plans` | Pricing |
| `/families/data` | data lineage and embedded analytics | | `Data Tools: SQL Lineage & Embedded Analytics` | (pillar) |
| `/families/geo` | india real estate market data & location intelligence | | `Geo: Real-Estate Maps & Location Data for India` | (pillar) |
| `/families/developer-ai` | api change automation & ai agent collaboration | | `Developer & AI Tools: API Drift & Shared Agents` | (pillar) |
| `/families/cloud` | small app hosting | | `Cloud: Simple Hosting for Small Apps` | (pillar) |

**Rules:**
- The focus keyword goes in the title, H1, the first 100 words, one H2, the meta description, and the anchor text of internal links pointing to that page.
- Never target the same primary keyword on two URLs. Watch `/open-source` against `/products/lineage` for overlap.
- Use the "<Product> by Noesis" name in body copy. Don't put "Noesis" twice in a title; the `%s | Noesis` template already adds it.

## 4. Content architecture & calendar (hub-and-spoke)

Pillars are the 4 family pages. Spokes are new `/guides/*` (how-to and explainer) and `/compare/*` routes, added to the MDX registry so they flow into the sitemap automatically. Publish 2 spokes per week, highest-opportunity first.

| Week | Spoke (URL) | Focus keyword | Type | Pillar |
|---|---|---|---|---|
| 1 | `/guides/automate-api-deprecation-fixes` | automatic pull request api deprecation fix | How-to with an example PR | Dev & AI |
| 1 | `/guides/sql-server-stored-procedure-lineage` | sql server stored procedure lineage | How-to with CLI output and limits (dynamic SQL, `SELECT *`) | Data |
| 2 | `/guides/multiplayer-ai-agent-sessions` | claude code live collaboration share session | Explainer | Dev & AI |
| 2 | `/compare/lineage-tools` | lineage vs dataedo / infotracker / sqllineage | Honest comparison table | Data |
| 3 | `/guides/multi-tenant-dashboards-embed-tokens` | multi tenant dashboard row level security embed token | How-to (architecture diagram) | Data |
| 3 | `/guides/sql-server-dependency-analysis` | sql server dependency analysis column level | Explainer (limits of `sys.sql_expression_dependencies`) | Data |
| 4 | `/compare/api-change-tools` | patchwire vs alternatives | Comparison | Dev & AI |
| 4 | `/guides/table-vs-column-lineage` | table vs column level lineage | Definition explainer (AEO magnet) | Data |
| 5 | `/compare/metabase-embedded-alternative` | metabase embedding alternative | Comparison | Data |
| 5 | `/guides/site-scoring-methodology` | site selection scoring methodology | Methodology document (Terra) | Geo |
| 6 | `/guides/india-housing-supply-price-trends` | housing supply and price trends india city | Data article, quarterly refresh | Geo |
| 6 | Case study expansion (`/case-study`) | sql server missing database dependency | 1,000+ words, with numbers | Data |
| 7+ | Atlas city and micro-market pages (≤ 10 at first) | "<city> property price trends map" | Programmatic, from licensed data only | Geo |
| Hold | `/compare/heroku-alternative-small-apps` | heroku alternative small app | Comparison, published after Nook leaves early access | Cloud |

Atlas pages must follow rule 11: every data source needs a recorded licence in `noesis_atlas_sources`. Stay under 30 location pages, each with 60%+ unique content, unless quality is proven.

## 5. AEO: the answer-first page template

Answer engines (Google AI Overviews, ChatGPT search, Perplexity, Copilot) quote **self-contained passages**. Every product page and guide uses this skeleton:

1. **H1 containing the focus keyword.**
2. **Definition block (40–60 words) directly under the H1.** It says what the product is, who it's for, and the one differentiator, written so it still makes sense when quoted alone. Example for Lineage, using site facts only: *"Lineage by Noesis is an open-source command-line tool and viewer that maps column-level lineage across SQL Server and Postgres tables and stored procedures. It runs locally and uploads nothing unless you run the explicit share command. Install it from PyPI as `noesis-lineage`."*
3. **"How it works":** 3–5 numbered steps, plus a real screenshot with descriptive alt text.
4. **Question-led H2s.** Use the real questions from the audit (FULL-AUDIT-REPORT §4), each answered in 40–80 words before any elaboration.
5. **A specifics table:** limits, supported databases, pricing in INR, status (Live / Early access).
6. **A "Limits and what it doesn't do" section.** This builds trust and is highly citable.
7. **Proof:** case study, GitHub/PyPI links, changelog date.
8. **Byline and "Last updated" date** on guides, emitted in Article schema.
9. **CTA:** Open console / Join early access / `pip install`.

Q&A content is still welcome on the page itself. Do **not** add new FAQPage schema expecting a rich result, because Google retired FAQ rich results in May 2026. Use BreadcrumbList, SoftwareApplication, Article and Organization.

## 6. GEO: entity & AI-visibility playbook

| Step | Action | Where |
|---|---|---|
| 1 | One canonical host everywhere (www) | Q1 |
| 2 | Linked `@graph`: Organization (`#organization`, logo, `sameAs`, `disambiguatingDescription`: "Software product studio at usenoesis.dev; not Noesis Technologies or Noesis Solutions"), WebSite, one SoftwareApplication per product with `publisher` → `#organization` | `components/seo.ts`, fix kit 01/02 |
| 3 | `/llms.txt` with product list, statuses and key URLs, facts only, no instructions aimed at AI | fix kit 03 |
| 4 | Off-site consistency: identical name and one-liner on GitHub (website set, LICENSE added), PyPI `project_urls`, npm `homepage`, LinkedIn, X, Product Hunt | 05-copy-and-offsite.md |
| 5 | Earn third-party mentions that AI systems retrieve: Show HN, awesome-lists, dev.to/Hashnode tutorials (with canonical back to the site), AlternativeTo, StackShare, newsletters (PostgreSQL Weekly, Data Engineering Weekly) | S6 |
| 6 | Crawler policy: keep search and user-triggered bots allowed. **Decide** whether to allow AI training (`Content-Signal: ai-train=yes/no`). Allowing it increases the chance models learn the entity, at the cost of content reuse. | Q9, your decision |
| 7 | Apply the same `@id` graph on app and atlas (publisher → `#organization`), so all three hosts resolve to one entity | `apps/web`, `apps/atlas` layouts (S12) |
| 8 | Monthly: re-run the 6 grounding queries, log citations, and fix any factual errors at the source page | Recheck protocol |

## 7. Analytics & measurement plan (tags to be provided)

No analytics are currently installed on `apps/main-site`. The legacy doc's GA ID belongs to another site and **must not be reused**.

**I need from you:**
- [ ] GA4 Measurement ID (`G-XXXXXXXXXX`) for `usenoesis.dev`, ideally one property with data streams for www, app and atlas
- [ ] Optional: Microsoft Clarity project ID / PostHog key / GTM container ID, if you use them
- [ ] GSC verification: a DNS TXT record (Domain property) is preferred, so no meta tag is needed
- [ ] Bing Webmaster Tools: import from GSC, so no tag is needed

**Implementation (once the IDs arrive):**
- Store IDs in Vercel env vars, e.g. `NEXT_PUBLIC_GA_MEASUREMENT_ID` on `noesis-site`, never hard-coded (CLAUDE.md rule 12).
- Load with `next/script` `strategy="afterInteractive"` in `app/layout.tsx`, and only when the env var is set and `VERCEL_ENV === 'production'`, so previews don't pollute data.
- Add the analytics hosts to the CSP when S10 hardens it.
- Configure cross-domain measurement across `www.usenoesis.dev`, `app.usenoesis.dev` and `atlas.usenoesis.dev`: list all three under GA4 *Configure tag settings → Configure your domains*, and add the three hosts to the referral exclusion list so the www → app → atlas journey is one session.
- Tag each host's events with a `host`/`app` parameter (`site`, `console`, `atlas`) so reports can split by surface.
- Load the tag in all three apps (`apps/main-site`, `apps/web`, `apps/atlas`) through one shared component in `packages/ui`, with the Measurement ID from each project's env var.
- Update `/legal/privacy` to disclose analytics. Add a consent mechanism appropriate to India's DPDP Act.
- No personal data in events (rule: log counts, not values).

**Events (GA4 recommended names where they exist):**

| Event | Trigger | Params |
|---|---|---|
| `cta_click` | Any product CTA | `product`, `cta` (console / atlas / waitlist / pip), `location` |
| `sign_up` (outbound) | Click to `app.usenoesis.dev/sign-in` | `product` |
| `generate_lead` | Waitlist or contact submit success | `product` |
| `copy_install_command` | Copying `pip install noesis-lineage` | `product: lineage` |
| `view_pricing_plan` | Pricing card in view | `plan` |
| `outbound_github` | GitHub / PyPI link click | `destination` |

**Reports to build:**
- Organic landing pages × conversions.
- An "AI referrals" channel group: `chatgpt.com|perplexity.ai|claude.ai|gemini.google.com|copilot.microsoft.com`.
- GSC linked to GA4, so queries appear next to landing pages.
- Monthly: export GSC queries to re-rank the focus keywords in §3.

## 8. Technical baseline to keep (carried over from the legacy doc, adapted)

- **Next.js Metadata API:** title template, per-page canonical through `pageMetadata()`, and `generateMetadata` for every dynamic `/guides` and `/compare` slug (Article OG with `publishedTime` / `modifiedTime`).
- **Sitemap:** generated from the registry, with **`lastModified`** on every URL. Skip priority and changefreq, because Google ignores them.
- **Robots:** production allows all and non-production disallows all (already implemented). Add the Content-Signal line once you decide on it.
- **OG images:** keep the root `opengraph-image.tsx`, and add per-product OG images naming the product and focus keyword.
- **`next/font`:** already in use (IBM Plex, Newsreader). Keep `display: swap` with metric-matched fallbacks to protect CLS.
- **Performance budget:** home HTML under 100 KB raw. Lighthouse mobile ≥ 85. INP and LCP checked from CrUX once traffic exists.
- **Drift guard:** run `/seo drift baseline` after the Quick Wins ship and `/seo drift compare` before each release that touches the main site.

## 9. Decisions needed from you

1. ~~Canonical host~~ **Decided:** www is the main domain; `app` and `atlas` are the product subdomains. Code now defaults to these (see ACTION-PLAN Q1, Q11).
2. **AI training:** allow it or not (Content-Signal)?
3. **Names on /about:** which founder and team names can be published?
4. **GitHub:** keep the personal repo, or create a `usenoesis` organization and move or mirror the Lineage CLI repo there?
5. **Analytics stack:** GA4 only, or GA4 plus Clarity or PostHog?
