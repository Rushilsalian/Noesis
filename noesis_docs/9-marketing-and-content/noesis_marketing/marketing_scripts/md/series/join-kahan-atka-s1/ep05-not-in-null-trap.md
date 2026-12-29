# EP 05 · The NULL trap (NOT IN returns zero rows)

**Season 1 finale** · **Database:** any (speed part: PostgreSQL) · **Target:** 50s · **CTA:** Follow for Season 2

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **63 OK** ✅ | #23 The Statistic | 1 NULL. NOT IN. 0 rows. | 1 NULL = 0 ROWS |
| 55 OK | #2 Negative Command | Stop writing NOT IN with a subquery. NOT EXISTS likho. | STOP: NOT IN |
| 60 OK | #21 Mid-Sentence Start | LEFT JOIN hataya, NOT IN lagaya, aur result: 0 rows. | 0 ROWS. NO ERROR. |

## Script

```script
1 NULL. NOT IN. 0 rows.
LEFT JOIN hata ke NOT IN lagaya. Query slow, result khaali.
Bug nahi. SQL wahi kar raha hai jo likha.
x NOT IN 1, 2, NULL matlab: x not 1, AND not 2, AND not NULL.
NULL se compare ka answer TRUE nahi, UNKNOWN. Condition gayi.
Subquery mein ek NULL, aur ek bhi row pass nahi.
Speed: Postgres aksar NOT IN ko anti-join nahi bana pata.
Memory mein fit nahi hua, toh row by row check.
Fix: NOT EXISTS. Ya LEFT JOIN, jahan right side IS NULL.
Dono NULL sahi handle karte hain, dono anti-join bante hain.
Lineage mein column ka nullable flag dikhta hai.
Season 1 khatam. Season 2: humare apne cases. 1 NULL bhi miss mat karna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **1 NULL = 0 ROWS** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · EP 05 |
| 2 | `[SCR]` diff: LEFT JOIN → NOT IN, result "(0 rows)" | 0 ROWS. NO ERROR. |
| 3 | `[OTS]` | SQL IS RIGHT. WE'RE WRONG. |
| 4 | `[TXT]` `x <> 1 AND x <> 2 AND x <> NULL` | NOT IN = AND CHAIN |
| 5 | `[TXT]` `x <> NULL → UNKNOWN` in red | NULL → UNKNOWN |
| 6 | `[ZM]` | 1 NULL KILLS ALL |
| 7 | `[SCR]` Postgres plan: `SubPlan` / `NOT (hashed SubPlan)` | NO ANTI-JOIN |
| 8 | `[SCR]` plan with plain `SubPlan` once work_mem is small | ROW BY ROW 🐢 |
| 9 | `[SCR]` `WHERE NOT EXISTS (SELECT 1 ...)` | FIX: NOT EXISTS |
| 10 | `[SCR]` plan: `Hash Anti Join` | ANTI JOIN ✅ |
| 11 | `[SCR]` Lineage column list with nullable flag | CHECK NULLABLE |
| 12 | `[SIL]` | SEASON 2: OUR OWN CASES |

## Demo setup (PostgreSQL)

```sql
SELECT c.id FROM customers c WHERE c.id NOT IN (SELECT o.customer_id FROM orders o);       -- 0 rows if any customer_id is NULL
SELECT c.id FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
SET work_mem = '64kB';  -- shows the non-hashed SubPlan on a big orders table
```

## Accuracy notes

- The zero-rows behaviour is standard SQL and the same in every major database.
- The **speed** part is PostgreSQL-specific: the planner generally can't turn `NOT IN (subquery)` into an anti-join because of NULL semantics. It uses a hashed SubPlan if it fits in `work_mem`, and a per-row SubPlan if it doesn't. SQL Server handles NOT IN with extra NULL checks, which is a different shape. Hence "aksar" (often) and "Postgres" in the script.
- The brief called this "correlated subquery drag". `NOT IN (SELECT ...)` here is **not** correlated, so the title avoids that word.
- Lineage stores `nullable` per column from the catalog. The script only claims you can *see* it.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  125 words  ·  ~45.5s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.2s  HOOK    1 NULL. NOT IN. 0 rows.
  0:02.2   4.0s          LEFT JOIN hata ke NOT IN lagaya. Query slow, result khaali.
  0:06.2   3.3s          Bug nahi. SQL wahi kar raha hai jo likha.
  0:09.4   5.8s          x NOT IN 1, 2, NULL matlab: x not 1, AND not 2, AND not NULL.
                         ^ 5.8s on one beat
  0:15.3   3.6s          NULL se compare ka answer TRUE nahi, UNKNOWN. Condition gayi.
  0:18.9   3.6s          Subquery mein ek NULL, aur ek bhi row pass nahi.
  0:22.6   3.6s  MID     Speed: Postgres aksar NOT IN ko anti-join nahi bana pata.
  0:26.2   3.6s          Memory mein fit nahi hua, toh row by row check.
  0:29.8   4.0s          Fix: NOT EXISTS. Ya LEFT JOIN, jahan right side IS NULL.
  0:33.8   3.6s          Dono NULL sahi handle karte hain, dono anti-join bante hain.
  0:37.5   2.9s          Lineage mein column ka nullable flag dikhta hai.
  0:40.4   5.1s  CTA     Season 1 khatam. Season 2: humare apne cases. 1 NULL bhi miss mat karna.
                         ^ 5.1s on one beat
------------------------------------------------------------------------
  - Beat(s) 4, 12 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 8-10 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "1, null" from the hook. Second watches are free reach.
  - Length is on target (45.5s against 50.0s).
```
