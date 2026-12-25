---
title: "0% CPU and the query is still stuck: blocking vs slow"
slug: sql-server-blocking-vs-slow-query
type: blog
product: none (teach)
keyword: sql server query blocked locking how to find blocker
meta_description: A query that hangs with idle CPU is usually waiting on a lock. How to find the head blocker, why long transactions cause it, and what to change.
related_content: series/join-kahan-atka-s1/ep04
status: draft
---

# 0% CPU and the query is still stuck

A report "hangs". You check the server: CPU is idle, disk is quiet. Tuning the query will not help, because the query is not slow. It is **waiting**.

## Slow vs blocked

| | Slow | Blocked |
|---|---|---|
| CPU / I/O | busy | idle |
| Wait type | CPU, I/O | lock waits (`LCK_M_*`) |
| Fix | plan, indexes, statistics | find and shorten the blocker |

## Find the blocker (SQL Server)

```sql
SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time, r.status,
       t.text
FROM sys.dm_exec_requests r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t
WHERE r.blocking_session_id <> 0;
```

Follow `blocking_session_id` until you reach a session that is not itself blocked. That is the **head blocker**. Often it is not running anything now: it opened a transaction, did one update, and is sitting there.

PostgreSQL: `pg_stat_activity` with `pg_blocking_pids(pid)` gives the same answer.

## Typical causes

- **Long-open transactions**, such as an app that starts a transaction, calls an external API, then commits.
- **Missing indexes on update/delete predicates**, so the statement locks far more rows or pages than needed.
- **Mixing big reports and writes** on the same tables under default isolation.
- **Unfortunate lock ordering** that ends in a deadlock (the engine kills one victim; blocking is the slower, quieter relative).

## What to change

1. Keep transactions short: no user interaction or network calls inside them.
2. Index the columns used to find rows for updates and deletes.
3. Consider row-versioning isolation (`READ_COMMITTED_SNAPSHOT` in SQL Server) so readers do not wait for writers. Test it first; it changes behaviour and uses tempdb.
4. Do **not** sprinkle `NOLOCK` to "fix" it. It permits dirty and inconsistent reads and is not a performance feature.
5. Set `LOCK_TIMEOUT` where waiting forever is worse than failing.

## Takeaway

Before you rewrite a query, ask: is it working or waiting? Idle CPU plus a long wait is a blocking problem.
