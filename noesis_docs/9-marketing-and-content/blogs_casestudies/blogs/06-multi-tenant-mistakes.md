---
title: "Seven multi-tenant analytics mistakes that leak one customer's data to another"
slug: multi-tenant-analytics-mistakes
type: blog
product: Embed
keyword: multi tenant saas data isolation dashboard
meta_description: Seven common ways SaaS teams leak tenant data in customer-facing dashboards, from trusting a frontend tenant id to forgetting the cache key, and how to design them out.
related_content: series/ek-where-clause-door, reels/10-embed-where-clause
status: draft
---

# Seven multi-tenant analytics mistakes that leak one customer's data to another

Every multi-tenant SaaS is one forgotten `WHERE tenant_id = ?` away from showing a customer someone else's numbers. In analytics the risk is higher, because queries are flexible, joined and cached. These seven mistakes show up again and again.

## 1. Taking the tenant id from the browser

If the frontend sends `tenant_id=42`, a user can send `43`. **The tenant must come from something the server verified**: a session, or a short-lived signed token minted by your backend. Never from a request parameter the client controls.

## 2. Filtering in the UI, not the query

Hiding other tenants' rows in JavaScript still ships them over the wire. Filter in SQL, on the server.

## 3. Relying on every developer to remember the filter

A rule that depends on memory fails on the 200th query. Make isolation structural: the filter is **injected** by the query layer for every dataset, and a dataset cannot be made available without declaring which column holds the tenant.

## 4. Forgetting the tenant in the cache key

Two tenants run the same dashboard; the result is cached under the query text alone. Tenant B gets tenant A's cached result. Always include the tenant (and any other scoping value) in the cache key.

## 5. The export endpoint that skips the filter

The dashboard path is careful. The "Download CSV" route was written separately, months later, and calls the database directly. Every route that returns data must go through the same filtered path.

## 6. Long-lived tokens

A token that works for a year is a credential that leaks for a year. Use short-lived tokens, mint them server-side per session, and expire them quickly.

## 7. "Login as customer" with no audit trail

Support impersonation is useful and dangerous. Log who did it, when, and for which tenant, and make the log hard to alter.

## A design that removes the footguns

- The tenant filter comes **only from a verified token**, never from the client.
- It is **injected server-side** into every query.
- Each embeddable dataset **must declare a tenant column**.
- Connections use a **read-only** database login, with statement timeouts and row caps.
- Query parameters are **bound values**, never concatenated into SQL.
- Access is audit-logged.

This is how Embed by Noesis is built: your server mints a short-lived signed token, and the filter is applied on every query. You still own your own data model and should add tests that prove tenant A cannot read tenant B, including the cache and export paths.

## A 10-minute test you can run today

1. Log in as tenant A, open a dashboard, copy the request.
2. Change any id or filter value in the request to tenant B's.
3. Repeat for the export route and for a second, cached request.

If any returns B's data, you have found your WHERE clause.

---

*Embed by Noesis: embedded dashboards for B2B SaaS, with a free plan to try it. [Start free](https://app.usenoesis.dev/app)*
