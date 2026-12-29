# EP 08 · Tenant-first index (our case)

**Season 2: humare apne cases** · **Database:** PostgreSQL (applies to any multi-tenant schema) · **Target:** 45s · **CTA:** Follow for EP 09
**Source:** `supabase/migrations/20261202000300_noesis_demo_data.sql` → `create index noesis_demo_orders_tenant_date_idx on public.noesis_demo_orders (tenant_id, order_date);`, plus the tenant filter Embed injects into every query.

## Hooks

| Score | Formula | Spoken | On screen |
|---|---|---|---|
| **56 OK** ✅ | #7 Wrong Way, Right Way | Multi-tenant SaaS? Index ka first column galat hai. | INDEX COLUMN #1 = WRONG |
| 47 WEAK | #8 Insider Leak | Humare demo database ka sirf 1 index. Aur kyun. | OUR 1 INDEX. WHY. |
| 52 OK | #3 Nobody Tells You | Nobody tells you: index mein column order matter karta hai. | ORDER MATTERS |

## Script

```script
Multi-tenant SaaS? Index ka first column galat hai.
Embed ka demo database dekho. Orders pe ek index: tenant_id, phir order_date.
Order random nahi hai.
Embed har query mein tenant filter khud lagata hai. Har query.
Aur dashboards ka favourite filter? Date range. Last 30 din, is quarter.
Toh har query bolti hai: ye tenant, aur ye dates.
Index tenant_id se shuru, toh database seedha us tenant ke hisse pe jaata hai, phir dates padhta hai.
Ulta hota, date pehle, toh har date mein saare tenants mixed milte.
Equality wala column pehle, range wala baad mein.
JOIN mein bhi tenant_id ko join key mein rakho, aur index usi se shuru karo.
Agla case: customer ka JOIN phat jaaye toh. Tab tak, first column check karo.
```

## Shots and on-screen text

| Beat | Shot | Card |
|---|---|---|
| 1 | `[SIL]` | **INDEX COLUMN #1 = WRONG** |
| sting | `[TXT]` | JOIN KAHAN ATKA? · S2 EP 08 |
| 2 | `[SCR]` the `create index ... (tenant_id, order_date)` line | (tenant_id, order_date) |
| 3 | `[OTS]` | NOT RANDOM |
| 4 | `[TXT]` `WHERE tenant_id = $1` added to every query | EVERY QUERY: TENANT |
| 5 | `[SCR]` date-range filter in an Embed dashboard | + DATE RANGE |
| 6 | `[OTS]` | TENANT + DATES |
| 7 | `[TXT]` bookshelf analogy: section per tenant, sorted by date | JUMP TO TENANT, READ RANGE |
| 8 | `[TXT]` same shelf sorted by date, tenants mixed | DATE FIRST = MIXED |
| 9 | `[ZM]` | EQUALITY FIRST, RANGE LAST |
| 10 | `[SCR]` `JOIN order_items i ON i.tenant_id = o.tenant_id AND i.order_id = o.id` | TENANT IN JOIN KEY |
| 11 | `[SIL]` | NEXT: WHEN JOINS EXPLODE |

## Demo setup (PostgreSQL)

```sql
CREATE TABLE orders (tenant_id int, order_date date, amount int);
-- load several tenants × years of data
CREATE INDEX a ON orders (order_date, tenant_id);
EXPLAIN (ANALYZE, BUFFERS) SELECT sum(amount) FROM orders WHERE tenant_id = 2 AND order_date >= now() - interval '30 days';
DROP INDEX a; CREATE INDEX b ON orders (tenant_id, order_date);   -- re-run, compare "Buffers: shared hit/read"
```
Compare **buffers read**, not just time. That's the honest metric on a small demo.

## Accuracy notes

- The index and the always-on tenant filter are facts from the migration and the query engine (CLAUDE.md rule 8). Don't claim we benchmarked the two orders against each other; the handoff doesn't record a benchmark. The demo above is how you get your own numbers.
- "Equality first, range last" is a rule of thumb for B-tree composite indexes. There are exceptions (skip scans, very low-cardinality tenants), so "simple rule" is the right strength.

## Beat sheet

Estimated by `beats.py` at 165 wpm. Hinglish usually comes out faster, so time your own read and re-run with `--wpm`.

```text

BEAT SHEET  ·  128 words  ·  ~46.5s at 165 wpm  ·  target 50.0s
========================================================================
  0:00.0   2.9s  HOOK    Multi-tenant SaaS? Index ka first column galat hai.
  0:02.9   5.1s          Embed ka demo database dekho. Orders pe ek index: tenant_id, phir order_date.
                         ^ 5.1s on one beat
  0:08.0   1.4s          Order random nahi hai.
  0:09.4   4.0s          Embed har query mein tenant filter khud lagata hai. Har query.
  0:13.4   4.4s          Aur dashboards ka favourite filter? Date range. Last 30 din, is quarter.
                         ^ 4.4s on one beat
  0:17.8   3.6s          Toh har query bolti hai: ye tenant, aur ye dates.
  0:21.4   6.9s  MID     Index tenant_id se shuru, toh database seedha us tenant ke hisse pe jaata hai, phir dates padhta hai.
                         ^ 6.9s on one beat
  0:28.4   4.4s          Ulta hota, date pehle, toh har date mein saare tenants mixed milte.
                         ^ 4.4s on one beat
  0:32.7   2.9s          Equality wala column pehle, range wala baad mein.
  0:35.6   5.8s          JOIN mein bhi tenant_id ko join key mein rakho, aur index usi se shuru karo.
                         ^ 5.8s on one beat
  0:41.5   5.1s  CTA     Agla case: customer ka JOIN phat jaaye toh. Tab tak, first column check karo.
                         ^ 5.1s on one beat
------------------------------------------------------------------------
  - Beat(s) 2, 5, 7, 8, 10, 11 run past 4s. Either split the line or change what is on screen inside it. A static frame is where people leave.
  - Beats 6-8 have nothing concrete in them. Put a number, a name or a price in one of them.
  - Loops: the last beat repeats "column, first, ka" from the hook. Second watches are free reach.
  - Length is on target (46.5s against 50.0s).
```
