---
title: "How a clinic-software team could ship customer dashboards without a six-month project"
slug: clinic-software-embedded-dashboards
type: case-study (illustrative scenario)
product: Embed
status: draft
---

> **Illustrative scenario, not a customer story.** The company, people and situation below are constructed to show how the product is used. No results or numbers are claimed. Replace with a real story, with permission, when you have one.

# A clinic-software team and the dashboard request

**Who.** A small team building appointment and billing software for multi-branch clinics. Their database is PostgreSQL, one schema, with a `clinic_id` column on every table.

## The challenge

Clinic owners keep asking for the same thing: daily appointments, revenue by doctor, no-show rates, and a Monday-morning summary. They currently export to Excel. The team knows what to build but not how to fit it between feature work, and they are worried about one thing in particular: **a clinic seeing another clinic's patients' data**.

## What they needed

- Dashboards that look like part of their product
- Absolute separation between clinics
- A read-only path to their production data
- Revenue shown in lakh/crore, as owners expect
- Something their two developers can integrate in days, not quarters

## The approach with Embed

1. **Connect read-only.** They create a read-only PostgreSQL login and connect it as a datasource.
2. **Model datasets.** `appointments`, `invoices` and `doctors` become datasets, each declaring `clinic_id` as the tenant column. A dataset without one cannot be embedded.
3. **Build dashboards visually**: appointments per day, revenue by doctor, a no-show chart.
4. **Mint a token on their server.** When a user opens the Reports tab, their backend creates a short-lived signed token carrying that clinic's id.
5. **Render the SDK.** The React component takes the token. The tenant filter is injected server-side on every query; the browser never supplies it.
6. **Schedule the Monday summary** by email to the clinic owner.

## What this changes

- The two developers write a token route and a component, not a charting stack.
- Isolation does not depend on remembering a `WHERE` clause in each query.
- Customer queries run read-only with statement timeouts and row caps, so a heavy dashboard cannot write to or overwhelm the production database.
- Indian number formatting is built in.

## What to watch

Embed is not a substitute for testing. The team should verify with two test clinics that tenant A cannot reach tenant B, including through any export path of their own. They should also check that the plan's published-dashboard and viewer limits fit their customer count.

## Takeaway

Analytics is something customers expect, but it does not have to be the quarter's project.

*Related reel series: "Ek WHERE Clause Door", episode 5 (clinic chain).*
