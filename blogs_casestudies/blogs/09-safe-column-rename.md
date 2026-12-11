---
title: "How to rename a database column without breaking three reports"
slug: safe-column-rename-impact-analysis
type: blog
product: Lineage
keyword: rename column sql server impact analysis
meta_description: A step-by-step process to find everything that depends on a column before you rename or drop it, using catalog metadata and column-level lineage.
related_content: series/legacy-ka-bhoot/ep03, ep05, reels/06-lineage-column-rename
status: draft
---

# How to rename a database column without breaking three reports

A one-line `sp_rename` can take down a dashboard you did not know existed. Here is a process that finds the dependants first.

## Step 1: define the change precisely

"Rename `orders.OrderDate` to `placed_at`" is different from "change its type" or "drop it". Each has a different blast radius. Write down which one it is.

## Step 2: find dependants in the database

Start with what the engine records:

```sql
SELECT referencing_schema_name, referencing_entity_name
FROM sys.dm_sql_referencing_entities('dbo.orders', 'OBJECT');
```

This is a start, not an answer. It misses references inside dynamic SQL, some cross-database references, and objects whose dependencies were never recorded.

## Step 3: trace at column level

Object-level dependencies tell you a procedure touches `orders`. They do not tell you whether it uses `OrderDate`. Column-level lineage does:

```bash
uvx noesis-lineage impact sales.orders --column OrderDate --direction down
```

It follows `direct`, `transform` and `aggregate` column edges to everything downstream: views, procedures, and the columns they feed.

## Step 4: look beyond the database

The database is not the whole story. Also check:

- BI tools and saved reports that select the column by name
- Application ORMs and raw SQL in repositories (`grep` for the column name)
- ETL jobs and SSIS packages (Lineage v1 does not cover SSIS or SQL Agent jobs)
- Exports and scheduled files consumed by other teams

## Step 5: deprecate, don't rip

1. Add the new column and keep the old one in sync (computed column or trigger).
2. Move consumers one at a time.
3. Watch for the old column being read (query store, audit, or a deliberately failing view in a test environment).
4. Drop it after a full business cycle, including month-end.

## Step 6: record it

Put the impact output in the pull request. The next person asking "why did we do this?" will find the evidence.

## Where tools help and where they do not

Lineage reports what it can parse. Modules marked `partial` or `failed` need a human. A clean impact result on a module that failed to parse is not a clean bill of health.

---

*Run it on your own schema: `uvx noesis-lineage scan --help`. Everything stays on your machine.*
