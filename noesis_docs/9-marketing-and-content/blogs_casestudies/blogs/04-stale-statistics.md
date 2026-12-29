---
title: "Fast yesterday, ten minutes today: stale statistics and plan regressions"
slug: stale-statistics-query-plan-regression
type: blog
product: none (teach)
keyword: sql server stale statistics slow query
meta_description: Why the same query suddenly gets slow with no code change, how the optimizer's row estimates go wrong, and how to check and refresh statistics safely.
related_content: series/join-kahan-atka-s1/ep03
status: draft
---

# Fast yesterday, ten minutes today

Nobody deployed anything. The query is byte-for-byte the same. It used to take a moment, and now it runs for minutes.

## What statistics are

The optimizer picks a plan from **estimates**: how many rows will this filter return? Those estimates come from **statistics**, small summaries of the distribution of values in a column or index.

If the data changed a lot since the statistics were built (a big import, a month-end load, a purge), the estimate can be wildly off. The optimizer then picks a plan that is right for the data it *believes* exists: a nested-loop join for what is now millions of rows, or a scan where a seek was better.

## Spotting it

In the **actual** execution plan, compare *Estimated Number of Rows* with *Actual Number of Rows* on each operator. A large gap, especially early in the plan, is the signature. A plan that is "correct for the wrong row count" is a stale-statistics problem, not a missing index.

## Checking (SQL Server)

```sql
SELECT OBJECT_NAME(s.object_id) AS tbl, s.name AS stat,
       sp.last_updated, sp.rows, sp.rows_sampled, sp.modification_counter
FROM sys.stats s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) sp
WHERE OBJECTPROPERTY(s.object_id, 'IsUserTable') = 1
ORDER BY sp.modification_counter DESC;
```

A high `modification_counter` relative to `rows`, and an old `last_updated`, point to staleness.

## Fixing

```sql
UPDATE STATISTICS dbo.orders;            -- default sampling
UPDATE STATISTICS dbo.orders WITH FULLSCAN;   -- slower, more accurate
```

PostgreSQL equivalent: `ANALYZE orders;` (autovacuum normally does this, but a large bulk load can outrun it).

Then **recompile** the problem query or procedure so it does not reuse the old plan, and compare actual plans before and after.

## Do it carefully

- Updating statistics on a large table costs I/O. Do it in a quiet window, and try the default sample before `FULLSCAN`.
- Schedule maintenance rather than relying on luck; auto-update thresholds are proportional to table size and can lag on big tables.
- If the plan is still bad after fresh statistics, the cause is something else (parameter sniffing, missing index, type mismatch). Do not keep refreshing statistics hoping.

## Takeaway

"Nothing changed" is rarely true: the **data** changed. When a query regresses with no deploy, check estimates versus actuals first.
