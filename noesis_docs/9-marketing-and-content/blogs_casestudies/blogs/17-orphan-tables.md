---
title: "Orphan tables: nobody reads them, nobody dares delete them"
slug: orphan-tables-safe-cleanup
type: blog
product: Lineage
keyword: find unused tables sql server before dropping
meta_description: A careful process for deciding whether a table is truly unused, from dependency analysis to usage stats to a reversible retirement plan.
related_content: IDEAS.md "Legacy DB ka postmortem"
status: draft
---

# Orphan tables: nobody reads them, nobody dares delete them

Every old database has them: `orders_backup_2019`, `tmp_import_final2`, `customers_old`. Storage and confusion accumulate, and nobody wants to be the one who dropped the table the finance team needed.

## Step 1: what the code says

Scan the database and look for tables with **no readers and no writers** in parsed procedures, views and functions. These are candidates, not verdicts.

```bash
uvx noesis-lineage scan ... -o lineage.json
uvx noesis-lineage impact dbo.customers_old --direction both
```

## Step 2: what the code cannot say

A table can be used by things outside parsed database code:

- BI tools, saved reports and Excel connections
- Application SQL and ORMs
- SSIS packages and Agent jobs (not covered by Lineage v1)
- Modules that failed or partly parsed, including dynamic SQL

## Step 3: what the engine says

Usage statistics help: SQL Server's `sys.dm_db_index_usage_stats` shows reads and writes since the last restart (it resets on restart, so a young counter proves little). Check size, last write and row counts too.

## Step 4: retire reversibly

1. Ask owners of each consumer team.
2. **Rename** the table (`customers_old__retire_2027q1`) rather than drop it, so anything still using it fails loudly and fixably.
3. Revoke access if you can.
4. Keep a backup, wait through a full business cycle (month-end, quarter-end), then drop.
5. Record the decision.

## Takeaway

"Nothing in the database uses it" is where the investigation starts, not where it ends.
