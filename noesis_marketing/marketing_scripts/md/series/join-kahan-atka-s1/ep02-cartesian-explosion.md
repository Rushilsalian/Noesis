# EP 02 · The accidental Cartesian explosion

**Season 1** · **Database:** any · **Target:** 50s · **CTA:** Follow for EP 03

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **83 STRONG** ✅ | #2 Negative Command | Stop joining child tables directly. 4 million rows. | 10K → 4,000,000 |
| 82 STRONG | #2 Negative Command | Stop joining 2 child tables directly. Ye 4 million rows banayega. | STOP JOINING CHILD TABLES |
| 30 WEAK | #21 Mid-Sentence Start | …aur tab query ne server ki poori memory kha li. | MEMORY: 100% 💀 |

## Script

```script
Stop joining child tables directly. 4 million rows.
Orders 10,000. Tickets 10,000. Result 4 million, aur revenue 400 guna.
Scene: customers, unke orders, unke support tickets. Ek query.
Orders aur tickets customer se jude hain. Ek doosre se nahi.
Ek customer ke 400 orders, 400 tickets. JOIN ke baad 1 lakh 60 hazaar rows.
Har order har ticket ke saath pair. Ise kehte hain fan-out.
ON mein broad OR daalo, toh aur rows.
Sabse khatarnak: SUM chalega, number aayega, aur galat hoga.
Fix: pehle aggregate, phir join.
Ek CTE mein orders ka sum, doosre mein tickets ka count.
Har CTE mein ek customer, ek row. Ab numbers sahi.
Embed ka row cap aur timeout database bachata hai. Fix phir bhi CTE hai.
Agla episode: 0 code change, 10 minute query. Child tables yaad rakhna.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **10K → 4,000,000** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · EP 02 |
| 2 | `[SCR]` revenue tile with an absurd value | REVENUE x400 🤡 |
| 3 | `[TXT]` 3 boxes: customers → orders, customers → tickets | 3 TABLES |
| 4 | `[TXT]` no line between orders and tickets | NO LINK BETWEEN THEM |
| 5 | `[SCR]` `COUNT(*)` for one customer = 160000 | 400 × 400 = 1,60,000 |
| 6 | `[TXT]` grid animation multiplying | FAN-OUT |
| 7 | `[SCR]` `ON ... OR ...` highlighted | BROAD OR = MORE ROWS |
| 8 | `[OTS]` | WRONG NUMBER, NO ERROR |
| 9 | `[OTS]` | AGGREGATE FIRST |
| 10 | `[SCR]` two CTEs | CTE: 1 ROW PER CUSTOMER |
| 11 | `[SCR]` correct result, row count 25 | CORRECT NUMBERS ✅ |
| 12 | `[SCR]` Embed error for row cap / timeout (demo workspace) | GUARDRAILS ≠ FIX |
| 13 | `[SIL]` | NEXT: 10 MINUTE QUERY |

## Demo setup

25 customers, 10,000 orders (400 each), 10,000 tickets (400 each):

```sql
-- the explosion
SELECT c.id, SUM(o.amount) AS revenue, COUNT(t.id) AS tickets
FROM customers c
JOIN orders  o ON o.customer_id = c.id
JOIN tickets t ON t.customer_id = c.id
GROUP BY c.id;            -- 25 × 400 × 400 = 4,000,000 joined rows, revenue ×400

-- the fix
WITH o AS (SELECT customer_id, SUM(amount) revenue FROM orders  GROUP BY customer_id),
     t AS (SELECT customer_id, COUNT(*)    tickets FROM tickets GROUP BY customer_id)
SELECT c.id, o.revenue, t.tickets
FROM customers c LEFT JOIN o ON o.customer_id = c.id LEFT JOIN t ON t.customer_id = c.id;
```
The maths is exact for this data: 400 × 400 × 25 = 4,000,000. Revenue is inflated by exactly 400×, the ticket count per customer.

## Accuracy notes

- The brief says "each table has 10,000 rows". In this demo `customers` has 25 rows and the other two have 10,000. Say "orders aur tickets 10,000 each" if anyone asks.
- Embed guardrails are real: Postgres runs each query in `BEGIN READ ONLY` with a transaction-local `statement_timeout`, and SQL Server streams results and cancels at the row cap (`packages/query-engine/src/connectors/`). Show the guardrail error from a **demo** workspace only.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  134 words  ·  ~48.7s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.9s  HOOK    Stop joining child tables directly. 4 million rows.
  0:02.9   4.0s          Orders 10,000. Tickets 10,000. Result 4 million, aur revenue 400 guna.
  0:06.9   3.3s          Scene: customers, unke orders, unke support tickets. Ek query.
  0:10.2   4.0s          Orders aur tickets customer se jude hain. Ek doosre se nahi.
  0:14.2   5.5s          Ek customer ke 400 orders, 400 tickets. JOIN ke baad 1 lakh 60 hazaar rows.
                         ^ 5.5s on one beat
  0:19.6   4.0s          Har order har ticket ke saath pair. Ise kehte hain fan-out.
  0:23.6   2.9s  MID     ON mein broad OR daalo, toh aur rows.
  0:26.6   3.3s          Sabse khatarnak: SUM chalega, number aayega, aur galat hoga.
  0:29.8   1.8s          Fix: pehle aggregate, phir join.
  0:31.6   4.0s          Ek CTE mein orders ka sum, doosre mein tickets ka count.
  0:35.6   3.6s          Har CTE mein ek customer, ek row. Ab numbers sahi.
  0:39.3   5.1s          Embed ka row cap aur timeout database bachata hai. Fix phir bhi CTE hai.
                         ^ 5.1s on one beat
  0:44.4   4.4s  CTA     Agla episode: 0 code change, 10 minute query. Child tables yaad rakhna.
                         ^ 4.4s on one beat
------------------------------------------------------------------------
  - Beat(s) 5, 12, 13 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 7-9 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "child, tables" from the hook. Second watches are free reach.
  - Length is on target (48.7s against 50.0s).
```
