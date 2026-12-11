---
title: "Reviewing tenant isolation before launching customer-facing analytics"
slug: tenant-isolation-review-embedded-analytics
type: case-study (illustrative scenario)
product: Embed
status: draft
---

> **Illustrative scenario, not a customer story.** The logistics company and its engineers are constructed to illustrate a review process.

# A logistics SaaS and the go-live checklist

**Who.** A logistics SaaS (shipments, carriers, delivery partners) on SQL Server, with a `tenant_id` column across its tables. They are adding a "Delivery performance" dashboard for every customer.

## The concern

Their security-minded CTO has one question: *can customer A ever see customer B's shipments through this dashboard?*

## What the review covers

| Check | What "good" looks like |
|---|---|
| Where does the tenant id come from? | A short-lived token minted by the team's server, never a client parameter |
| How is the filter applied? | Injected by the query layer on every query |
| Can a dataset skip it? | No: every embeddable dataset must declare a tenant column |
| How are values passed? | As bound parameters, never concatenated into SQL |
| What can the database login do? | Read-only, with statement timeouts and row caps |
| What persists? | Queries run in a way that cannot persist writes |
| Token lifetime | Short, and minted per session |
| Cache | Keyed so tenants cannot share results |
| Audit | Workspace audit logs for actions |

## The approach

1. Connect with a read-only login and define datasets with `tenant_id` as the tenant column.
2. Mint tokens server-side; use the Embed skill or MCP server to generate a **test** token and run the go-live checklist.
3. Write their own isolation tests: log in as tenant A, tamper with identifiers, repeat for exports and cached requests.
4. Review the audit logs after the tests.

## What they still own

Embed enforces the filter in its own query path; the team's other endpoints, exports and admin tools remain their responsibility. The test plan must cover those.

## Takeaway

Isolation is easiest to trust when it is structural, and easiest to prove when you test it adversarially before a customer does.

*Related: blog 06, "Seven multi-tenant analytics mistakes".*
