# EP 04 · Locking and blocking (stuck on wait, not CPU)

**Season 1** · **Database:** SQL Server (with a PostgreSQL twist) · **Target:** 55s · **CTA:** Follow for EP 05

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| 51 OK | #3 Nobody Tells You | CPU 0%. Phir bhi SELECT 10 minute se stuck. | CPU 0%. STILL STUCK. |
| 30 WEAK | #21 Mid-Sentence Start | …aur culprit lunch pe gaya hua tha. | CULPRIT: AT LUNCH 🍛 |
| **80 STRONG** ✅ | #2 Negative Command | Stop restarting the server. Pehle blocker dhoondo. | DON'T RESTART. FIND THE BLOCKER. |

## Script

```script
Stop restarting the server. Pehle blocker dhoondo.
CPU 0%, phir bhi SELECT stuck. Matlab query wait kar rahi hai.
Kiska wait? Ek lock ka.
SQL Server pe sys.dm_exec_requests mein blocking_session_id dekho.
Culprit: ek UPDATE, transaction ke andar, bina commit.
Banda lunch pe hai. Uski transaction table pakad ke baithi hai.
Default READ COMMITTED mein SELECT lock chhutne ka wait karta hai.
Fix 1: write transactions chhote, updates batches mein.
Fix 2: READ COMMITTED SNAPSHOT. Reader ko last committed version milta hai.
Postgres mein reader writer ka wait nahi karta. Sahi.
Par ALTER TABLE lock queue mein phasa ho, toh SELECT bhi line mein.
Wahan pg_stat_activity mein wait_event dekho, aur DDL pe lock_timeout.
Agla episode: NOT IN aur 0 rows. Tab tak, blocker dhoondo, server nahi.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` hand hovering over a restart button | **DON'T RESTART. FIND THE BLOCKER.** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · EP 04 |
| 2 | `[SCR]` Task Manager / htop flat at 0% | CPU 0% = WAITING |
| 3 | `[TXT]` padlock | A LOCK |
| 4 | `[SCR]` `sys.dm_exec_requests` with `blocking_session_id` circled | FIND blocking_session_id |
| 5 | `[SCR]` second SSMS tab: `BEGIN TRAN; UPDATE ...` with no COMMIT | NO COMMIT 😶 |
| 6 | `[TXT]` empty chair + chai emoji | CULPRIT AT LUNCH |
| 7 | `[OTS]` | READ COMMITTED WAITS |
| 8 | `[SCR]` UPDATE in a batched `WHILE` loop of 5,000 rows | FIX 1: SMALL BATCHES |
| 9 | `[SCR]` `ALTER DATABASE ... SET READ_COMMITTED_SNAPSHOT ON` | FIX 2: RCSI |
| 10 | `[OTS]` | POSTGRES: READERS DON'T WAIT |
| 11 | `[SCR]` psql: ALTER waiting, SELECTs queued behind it | …UNLESS DDL IS QUEUED |
| 12 | `[SCR]` `pg_stat_activity` + `SET lock_timeout = '3s'` | CHECK wait_event |
| 13 | `[SIL]` | NEXT: NOT IN = 0 ROWS |

## Demo setup

SQL Server, database with `READ_COMMITTED_SNAPSHOT OFF`: session A runs `BEGIN TRAN; UPDATE orders SET amount = amount WHERE id < 1000;` (no commit). Session B runs the JOIN, which hangs. Session C: `SELECT session_id, blocking_session_id, wait_type FROM sys.dm_exec_requests WHERE blocking_session_id <> 0;`.

PostgreSQL twist: session A `BEGIN; SELECT * FROM orders LIMIT 1;` (holds a weak lock, stays open), session B `ALTER TABLE orders ADD COLUMN x int;` (waits), session C runs a SELECT, which queues behind B.

## Accuracy notes

- The brief's scenario (SELECT blocked by an uncommitted UPDATE) is **SQL Server-specific** under locking READ COMMITTED. In PostgreSQL (MVCC) plain readers do not wait for writers. The script says this explicitly, because Postgres viewers will comment otherwise.
- RCSI is a **database-level** setting. It adds tempdb version-store load and changes read semantics slightly. Say "test it first", and don't present it as free.
- Our own tie-in, if you want one line: Embed's read-only check on SQL Server sets `SET LOCK_TIMEOUT 1000`, so a probe can't hang forever behind someone else's lock (`packages/query-engine/src/connectors/mssql.ts`, `ddlProbe`).

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  134 words  ·  ~48.7s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.5s  HOOK    Stop restarting the server. Pehle blocker dhoondo.
  0:02.5   4.4s          CPU 0%, phir bhi SELECT stuck. Matlab query wait kar rahi hai.
                         ^ 4.4s on one beat
  0:06.9   1.8s          Kiska wait? Ek lock ka.
  0:08.7   4.4s          SQL Server pe sys.dm_exec_requests mein blocking_session_id dekho.
                         ^ 4.4s on one beat
  0:13.1   2.9s          Culprit: ek UPDATE, transaction ke andar, bina commit.
  0:16.0   4.0s          Banda lunch pe hai. Uski transaction table pakad ke baithi hai.
  0:20.0   4.0s          Default READ COMMITTED mein SELECT lock chhutne ka wait karta hai.
  0:24.0   2.9s  MID     Fix 1: write transactions chhote, updates batches mein.
  0:26.9   4.4s          Fix 2: READ COMMITTED SNAPSHOT. Reader ko last committed version milta hai.
                         ^ 4.4s on one beat
  0:31.3   3.3s          Postgres mein reader writer ka wait nahi karta. Sahi.
  0:34.5   4.7s          Par ALTER TABLE lock queue mein phasa ho, toh SELECT bhi line mein.
                         ^ 4.7s on one beat
  0:39.3   4.7s          Wahan pg_stat_activity mein wait_event dekho, aur DDL pe lock_timeout.
                         ^ 4.7s on one beat
  0:44.0   4.7s  CTA     Agla episode: NOT IN aur 0 rows. Tab tak, blocker dhoondo, server nahi.
                         ^ 4.7s on one beat
------------------------------------------------------------------------
  - Beat(s) 2, 4, 9, 11, 12, 13 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "blocker, dhoondo, server" from the hook. Second watches are free reach.
  - Length is on target (48.7s against 50.0s).
```
