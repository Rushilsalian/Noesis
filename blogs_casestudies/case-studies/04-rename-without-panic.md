---
title: "A column rename, with the blast radius known first"
slug: column-rename-impact-analysis-scenario
type: case-study (illustrative scenario)
product: Lineage
status: draft
---

> **Illustrative scenario, not a customer story.** Names and systems are constructed; no outcomes are claimed.

# The rename that was "just one line"

**Who.** A four-person product team on PostgreSQL. A product decision renames `orders.order_date` to `placed_at`, because "order date" is ambiguous (created? confirmed? paid?).

## The risk

The application code is easy to search. The database is not. Over three years, the team and a contractor wrote views for reporting and a few `plpgsql` functions for invoicing. Nobody remembers all of them.

## The approach

1. **Scan** the database locally: `noesis-lineage scan --dialect postgres ... -o lineage.json`.
2. **Trace the column downstream**:
   ```bash
   uvx noesis-lineage impact public.orders --column order_date --direction down
   ```
3. **Read the result** as a to-do list: the views and functions that read the column, and the columns they feed (for example a monthly revenue view that groups by it).
4. **Check what the tool cannot see**: the BI tool's saved queries, the app's raw SQL strings, and any module whose parse status is `partial`.
5. **Plan a safe sequence**: add `placed_at`, keep `order_date` in sync, migrate the views and functions, then application code, then retire the old name after a full billing cycle.
6. **Attach the impact output** to the pull request.

## Why this works

The impact analysis does not replace tests. It tells the team **what to test**, and where to look first.

## Limits worth stating

- Dynamic SQL built at run time is marked `partial` and needs manual review.
- Objects outside the database (BI tools, ETL, app code) need their own search.

## Takeaway

The cheapest time to find a dependency is before the change.

*Companion content: series "Legacy ka Bhoot", episodes 3 and 5.*
