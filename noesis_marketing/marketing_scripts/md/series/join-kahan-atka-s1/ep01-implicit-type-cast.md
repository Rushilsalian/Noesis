# EP 01 · The implicit type cast (silent index killer)

**Season 1** · **Database:** SQL Server (also MySQL) · **Target:** 50s · **CTA:** Follow for EP 02

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **51 OK** ✅ | #5 Time Collapse | Same JOIN. 15 second. Wajah: 1 data type. | 5 MS vs 15 SEC |
| 48 WEAK | #3 Nobody Tells You | Nobody tells you: index hone ke baad bhi JOIN full scan kar sakta hai. | INDEX HAI. PHIR BHI SCAN. |
| 63 OK | #23 The Statistic | 1 column INT, doosra VARCHAR. Index waste. | INT ≠ VARCHAR |

## Script

```script
Same JOIN. 15 second. Wajah: 1 data type.
Dono columns pe index hai. Sahi hone pe yahi JOIN 5 millisecond leta hai.
orders.user_id INT hai. users.user_id VARCHAR.
Itna sa farak. PR review mein kabhi nahi dikhta.
Execution plan kholo. Index seek nahi, scan.
Engine ko har row ka VARCHAR, INT mein convert karna pada.
Plan mein ye CONVERT_IMPLICIT naam se chhupa hai.
Column pe function laga, index bekaar.
Asli fix: dono columns ka type same karo.
Tab tak, cast us side pe karo jiska index nahi chahiye.
Stored procedure parameters bhi check karo. Wahan bhi yahi bug.
Lineage mein dono tables kholo, column types side by side.
Agla episode: 4 million rows. Tab tak, data type check karo.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` stopwatch on monitor | **5 MS vs 15 SEC** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · EP 01 |
| 2 | `[SCR]` same query after fixing the type, timer short | RIGHT TYPE = 5 MS |
| 3 | `[SCR]` two `CREATE TABLE` definitions, highlight types | INT vs VARCHAR |
| 4 | `[OTS]` | INVISIBLE IN CODE REVIEW |
| 5 | `[SCR]` actual plan, Index Scan operator circled | SCAN, NOT SEEK |
| 6 | `[ZM]` on operator tooltip | EVERY ROW CONVERTED |
| 7 | `[SCR]` CONVERT_IMPLICIT highlighted in plan XML / warning | CONVERT_IMPLICIT 🕵️ |
| 8 | `[TXT]` simple diagram: sorted index → function → useless | FUNCTION ON COLUMN = NO SEEK |
| 9 | `[SCR]` `ALTER TABLE ... ALTER COLUMN` | FIX: SAME TYPES |
| 10 | `[SCR]` `ON u.user_id = CAST(o.user_id AS varchar(20))` | TEMP FIX: CAST THE OTHER SIDE |
| 11 | `[HND]` | CHECK PROC PARAMETERS TOO |
| 12 | `[SCR]` Lineage node panel showing column dataType | SEE TYPES IN LINEAGE |
| 13 | `[SIL]` | NEXT: 4 MILLION ROWS |

## Demo setup (SQL Server)

```sql
CREATE TABLE users  (user_id varchar(20) NOT NULL PRIMARY KEY, name varchar(50));
CREATE TABLE orders (order_id int IDENTITY PRIMARY KEY, user_id int NOT NULL, amount int);
CREATE INDEX ix_orders_user ON orders(user_id);
-- load ~1M users and ~2M orders (e.g. with a numbers CTE), then:
SET STATISTICS TIME, IO ON;
SELECT u.name, SUM(o.amount)
FROM orders o JOIN users u ON u.user_id = o.user_id
WHERE o.user_id = 42 GROUP BY u.name;   -- note the plan, then fix the type and re-run
```
Measure both versions and say **your** numbers. 15 s vs 5 ms is the brief's target, not a measurement.

## Accuracy notes

- **SQL Server:** INT has higher data type precedence than VARCHAR, so the **VARCHAR side is converted**. That side's index can't be seeked. The INT side's index still can be.
- **MySQL:** comparing a string column with a number converts the string to a number, so the string column's index is not used for that comparison.
- **PostgreSQL:** `int = varchar` is an error (no operator), so this exact bug doesn't happen silently there. Don't say "every database".
- "Cast the other side" is a stopgap. Casting INT → VARCHAR changes the meaning if values have leading zeros (`'042'`). Say "temporary".
- Lineage shows column `dataType` per table (from the catalog scan). It does **not** flag mismatched join types automatically, and it does not read execution plans. The script only says "column types side by side".

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  123 words  ·  ~44.7s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.9s  HOOK    Same JOIN. 15 second. Wajah: 1 data type.
  0:02.9   5.1s          Dono columns pe index hai. Sahi hone pe yahi JOIN 5 millisecond leta hai.
                         ^ 5.1s on one beat
  0:08.0   3.3s          orders.user_id INT hai. users.user_id VARCHAR.
  0:11.3   3.3s          Itna sa farak. PR review mein kabhi nahi dikhta.
  0:14.6   2.5s          Execution plan kholo. Index seek nahi, scan.
  0:17.1   4.0s          Engine ko har row ka VARCHAR, INT mein convert karna pada.
  0:21.1   3.3s  MID     Plan mein ye CONVERT_IMPLICIT naam se chhupa hai.
  0:24.4   2.2s          Column pe function laga, index bekaar.
  0:26.6   2.9s          Asli fix: dono columns ka type same karo.
  0:29.4   4.0s          Tab tak, cast us side pe karo jiska index nahi chahiye.
  0:33.5   3.6s          Stored procedure parameters bhi check karo. Wahan bhi yahi bug.
  0:37.1   3.6s          Lineage mein dono tables kholo, column types side by side.
  0:40.7   4.0s  CTA     Agla episode: 4 million rows. Tab tak, data type check karo.
------------------------------------------------------------------------
  - Beat(s) 2 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 6-8 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "data, type" from the hook. Second watches are free reach.
  - 5.3s under target. Either add 14 words or shoot it short. Short is usually right.
```
