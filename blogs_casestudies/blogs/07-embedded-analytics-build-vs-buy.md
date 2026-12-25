---
title: "Embedded analytics: build vs buy for a small SaaS team"
slug: embedded-analytics-build-vs-buy
type: blog
product: Embed
keyword: embedded analytics build vs buy saas
meta_description: What it really takes to build customer-facing dashboards in-house, what to look for when buying, and a checklist for deciding as a small B2B SaaS team.
related_content: reels/12-embed-dollar-pricing, reels/14-embed-3-steps
status: draft
verify_before_publish: Embed plan prices and limits (packages/shared/src/billing.ts) and the live pricing page
---

# Embedded analytics: build vs buy for a small SaaS team

Customers expect dashboards inside the software they pay for. For a small team the question is not "can we build it?" (you can) but "what does it cost us in roadmap?"

## What building actually includes

The chart is the easy 10%. The rest:

- **Chart library and theming** that matches your product
- **A dataset layer**: what can be queried, and by whom
- **Filters and drill-down** that people expect
- **Multi-tenant security**: the filter that keeps customers apart, and tests that prove it
- **Caching and limits** so one heavy dashboard cannot hurt your production database
- **Scheduled email reports**
- **Audit logs** and a way to debug "why does this number look wrong?"
- **Ongoing maintenance**, because dashboards never stay finished

Estimate it honestly in sprints, then ask what those sprints would have shipped in your core product.

## What to look for when buying

| Question | Why it matters |
|---|---|
| How is tenant isolation enforced? | Should be server-side and structural, not a convention |
| Does it connect read-only to your database? | You should never hand over write access |
| What does pricing look like at your size? | Per-viewer or "contact sales" pricing can break a small SaaS margin |
| Can you restyle it fully? | Dashboards should look like your product |
| Is the client SDK inspectable? | You are putting it inside your app |
| What if you leave? | Dashboards defined as data are easier to move than code |

## Where Embed by Noesis fits

Embed is built for B2B SaaS teams (clinic, school, logistics, real-estate, HR and retail software are the examples we hear about). It connects to PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake or ClickHouse with a read-only user; you define datasets with a tenant column, build dashboards visually, and drop in a React or web-component SDK.

- Open-source client SDK (Apache-2.0)
- Server-side tenant isolation from a short-lived signed token
- Indian lakh/crore number formatting built in
- Pricing in INR, monthly tiers. At the time of writing: a free plan (2 published dashboards, 50 monthly active viewers), Starter at ₹2,999/month and Growth at ₹9,999/month. *Check the live pricing page before publishing this.*

## A decision rule

Build if analytics **is** your product. Buy if analytics is a feature your customers need so they stay. A feature should not take the quarter.

---

*Try Embed on the free plan: [app.usenoesis.dev/app](https://app.usenoesis.dev/app)*
