# Growth plan: Lineage and Embed

Written 2026-12-22. Extends `docs/seo_strategy/SEO-GEO-AEO-MASTER-PLAN.md`; where the two disagree on priority, this file wins, because it uses measured keyword data.

- [`launch-kit.md`](launch-kit.md): listing copy, launch posts and the backlink queue
- [`outreach.md`](outreach.md): finding prospects, messages, discovery call and onboarding

## Baseline (2026-12-22)

| Measure | Value | Source |
|---|---|---|
| Web results for `usenoesis` or `noesis-lineage` | None found | Web search |
| Referring domains | 209, authority score 0, all nofollow, all new | Semrush |
| Real referring domains | None in the 12 strongest: all `.shop`/`.xyz` spam | Semrush sample |
| Published articles on the site | 0 before this change, 20 after | Repo |

**The spam links:** do nothing. Do not disavow unless Search Console shows a manual action. If anyone was paid for "SEO links", stop: one of the domains is `linksseo.shop`.

## Decisions

1. **Lineage is the audience engine, Embed is the revenue engine.** Lineage is free and gives developers a reason to link to us. Embed has the budget: advertisers bid about $60 a click for its main keyword.
2. **First customers come from direct outreach, not SEO.** A new domain takes months to rank. SEO work now pays off from about month 4.
3. **Sell Embed in India first.** Billing is manual UPI in INR, so overseas buyers cannot pay today. Lineage distribution is global because it is free.
4. **One offer per product until ten customers.** Lineage: free database map review. Embed: we build your first dashboard with you.

## Who we sell to

| | Embed | Lineage app |
|---|---|---|
| Company | B2B SaaS in India, 5 to 50 people, product in production | Company or consultancy with a SQL Server estate older than five years |
| Buyer | Founder or CTO | Head of data, DBA lead, migration consultant |
| Trigger | Customers export to Excel; "reports" on the public roadmap; hiring a frontend developer for dashboards | Migration, new team inherits a database, failed release, audit |
| Pain in their words | "Every customer wants a different report" | "Nobody knows what this procedure does" |
| Offer | First dashboard live in their staging app, built together | 45-minute review of their own map; they run the scan |
| Disqualify | No tenant column; needs end users to build reports; needs card billing | Logic mostly in SSIS or dynamic SQL |

## Keywords, measured (Semrush, US unless noted, November 2026)

| Keyword | Volume | Difficulty | Page |
|---|---:|---:|---|
| embedded analytics for saas | 170 | 8 | `/products/embed` |
| column level lineage | 140 | 11 | `/guides/column-level-lineage` |
| customer facing analytics | 90 | 13 | `/guides/white-label-analytics-for-saas` |
| white label analytics | 210 | 14 | `/guides/white-label-analytics-for-saas` |
| sql server rename column | 320 | 15 | `/guides/sql-server-rename-column-safely` |
| sql server update statistics | 170 | 15 | `/guides/sql-server-update-statistics` |
| indian number format (India) | 260 | 18 | `/guides/indian-number-format-lakh-crore-javascript` |
| open source data lineage tools | 30 | 20 | `/guides/open-source-data-lineage-tools-sql-server` |
| schema drift | 260 | 21 | `/guides/schema-drift-detection` |
| sql server blocking | 50 | 30 | `/guides/sql-server-blocking-find-head-blocker` |
| metabase embedding | 70 | 35 | Not targeted yet |
| embedded analytics | 1,600 | 47 | Later, after 20 real referring domains |

"SQL Server data lineage" gets about 20 searches a month. Keep it on the product page, but do not expect traffic from it. The rename and statistics guides bring the same readers in larger numbers.

## 90 days

| Weeks | Site and SEO | Distribution | Sales |
|---|---|---|---|
| 1 | Deploy guides. Search Console domain property, submit 3 sitemaps. Bing import. Check GTM fires. | Fix GitHub, npm and PyPI links | List 100 Embed prospects |
| 2 | Request indexing for the 6 easiest pages | Publish MCP server to PyPI and the MCP registry. Directory listings. | 10 messages a day |
| 3 | Refresh based on first impressions | Show HN for Lineage | Follow up; run discovery calls |
| 4 to 6 | 1 new guide a week from call questions | r/SQLServer and r/dataengineering answers; 2 guest posts pitched | 3 pilots running |
| 7 to 9 | First real customer story, with permission | Product Hunt for Embed | Convert pilots to Starter |
| 10 to 13 | Update guides ranked 5 to 20 | Newsletter pitches using the customer story | Ask each customer for one introduction |

## Targets

These are planning targets, not forecasts.

| | Day 30 | Day 90 |
|---|---:|---:|
| Real referring domains | 8 | 25 |
| Guides indexed | 15 | 25 |
| Embed conversations | 10 | 30 |
| Embed pilots | 2 | 8 |
| Paying workspaces | 0 | 3 |

**Change course if:** fewer than 5 replies per 100 messages after 200 messages (the segment or offer is wrong); or guides are indexed for 45 days with no impressions (re-map keywords).

## Weekly, 60 minutes

1. Search Console: queries at positions 5 to 20. Improve that page first.
2. Count: messages, replies, calls, pilots, paid.
3. Write down questions prospects asked. The most common one is next week's guide.

## Blockers only the founder can clear

- [ ] **Analytics.** The site loaded GTM without its start event, so page view triggers could not fire. Fixed on `apps/main-site`. Confirm in GTM Preview that GA4 receives `page_view`, and add a GA4 event tag for `generate_lead`. `apps/web` has the same bug; it was left alone because the privacy page describes analytics for the marketing site only.
- [ ] **Overseas payment.** UPI only means no revenue outside India. CLAUDE.md rule 7 makes this a founder decision.
- [ ] **A named founder on `/about`.** Buyers who hand over database credentials check who is behind the product.
- [ ] **`noesis-lineage-mcp` on PyPI.** It is not published, so people must install it from Git, and MCP directories expect a package.
