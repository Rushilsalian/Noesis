# EP 03 · Join order and stale statistics

**Season 1** · **Database:** PostgreSQL and SQL Server · **Target:** 50s · **CTA:** Follow for EP 04

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #21 Mid-Sentence Start | 0 code change. Query still 10 minute ki. | 0 CODE CHANGES. 10 MIN. |
| 48 WEAK | #3 Nobody Tells You | Nobody tells you: query plan data ke saath badalta hai, code ke saath nahi. | DATA CHANGED. PLAN CHANGED. |
| 43 WEAK | #8 Insider Leak | Optimizer ka secret: wo tumhare data ko nahi, statistics ko dekhta hai. | OPTIMIZER IS GUESSING |

## Script

```script
0 code change. Query still 10 minute ki.
Kal fine thi. Toh badla kya? Data.
Raat ko batch job ne 20 lakh rows daali.
Optimizer purani statistics dekh raha hai. Use lagta hai table chhoti hai.
Toh usne nested loop chuna. Har row ke liye ek lookup.
Hazaar rows ke liye perfect. 20 lakh ke liye game over.
Plan kholo. Estimated rows aur actual rows dekho.
Bada farak? Culprit wahi hai.
Fix: Postgres mein ANALYZE, SQL Server mein UPDATE STATISTICS.
Sahi count mila, toh optimizer khud hash join lega.
Query hint last resort hai. Aaj bachata hai, kal fasaata hai.
Bade data load ke baad ANALYZE ko job ka hissa banao.
Agla episode: CPU 0%, query stuck. Follow karo, 10 minute bachenge.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **0 CODE CHANGES. 10 MIN.** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · EP 03 |
| 2 | `[OTS]` | DATA CHANGED |
| 3 | `[SCR]` job log: 2,000,000 rows inserted | +20 LAKH ROWS |
| 4 | `[TXT]` optimizer "brain" thinking "~5,000 rows" | OPTIMIZER: "CHHOTI TABLE HAI" |
| 5 | `[SCR]` plan: Nested Loop | NESTED LOOP |
| 6 | `[TXT]` counter spinning to 2,000,000 lookups | 20 LAKH LOOKUPS |
| 7 | `[SCR]` `EXPLAIN ANALYZE`: `rows=5000` vs `actual rows=2000000` circled | ESTIMATED vs ACTUAL |
| 8 | `[ZM]` | BIG GAP = CULPRIT |
| 9 | `[SCR]` `ANALYZE orders;` / `UPDATE STATISTICS dbo.orders;` | UPDATE STATS |
| 10 | `[SCR]` new plan: Hash Join, timer short | HASH JOIN ✅ |
| 11 | `[OTS]` | HINTS = LAST RESORT |
| 12 | `[HND]` | ANALYZE AFTER BIG LOADS |
| 13 | `[SIL]` | NEXT: 0% CPU |

## Demo setup (PostgreSQL)

```sql
ALTER TABLE orders SET (autovacuum_enabled = off);   -- demo only, so stats stay stale
-- load a small orders table, ANALYZE it, then bulk insert 2,000,000 rows without ANALYZE
EXPLAIN (ANALYZE, BUFFERS) SELECT ... FROM orders o JOIN customers c ON c.id = o.customer_id WHERE ...;
ANALYZE orders;   -- re-run and compare plans
```
Getting a clean nested-loop vs hash-join flip can take a few tries (selective WHERE, indexed inner side). Use whatever runtimes you measure; 10 minutes is the brief's target.

## Accuracy notes

- The precise story: the optimizer **under-estimates** the rows, picks a nested loop because it thinks the outer side is small, and then runs millions of inner lookups. Say "estimated vs actual", which is the thing viewers can check themselves.
- PostgreSQL has **no built-in query hints** (only `enable_*` settings or the `pg_hint_plan` extension). SQL Server has `OPTION (HASH JOIN)` and friends. Don't show a Postgres hint as if it were standard.
- On SQL Server the other common cause of "fine yesterday, slow today" is **parameter sniffing**. That's a good future episode, and it's why the script doesn't claim stats are the only cause.
- Autovacuum / auto-update statistics usually catch up eventually. The problem is the window right after a big load.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  122 words  ·  ~44.4s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.9s  HOOK    0 code change. Query still 10 minute ki.
  0:02.9   2.5s          Kal fine thi. Toh badla kya? Data.
  0:05.5   3.3s          Raat ko batch job ne 20 lakh rows daali.
  0:08.7   4.4s          Optimizer purani statistics dekh raha hai. Use lagta hai table chhoti hai.
                         ^ 4.4s on one beat
  0:13.1   4.0s          Toh usne nested loop chuna. Har row ke liye ek lookup.
  0:17.1   4.0s          Hazaar rows ke liye perfect. 20 lakh ke liye game over.
  0:21.1   2.9s  MID     Plan kholo. Estimated rows aur actual rows dekho.
  0:24.0   1.8s          Bada farak? Culprit wahi hai.
  0:25.8   3.3s          Fix: Postgres mein ANALYZE, SQL Server mein UPDATE STATISTICS.
  0:29.1   3.3s          Sahi count mila, toh optimizer khud hash join lega.
  0:32.4   4.0s          Query hint last resort hai. Aaj bachata hai, kal fasaata hai.
  0:36.4   4.0s          Bade data load ke baad ANALYZE ko job ka hissa banao.
  0:40.4   4.0s  CTA     Agla episode: CPU 0%, query stuck. Follow karo, 10 minute bachenge.
------------------------------------------------------------------------
  - Beat(s) 4 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Loops: the last beat repeats "10, minute, query" from the hook. Second watches are free reach.
  - 5.6s under target. Either add 15 words or shoot it short. Short is usually right.
```
