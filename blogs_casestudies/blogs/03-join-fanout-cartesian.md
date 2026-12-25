---
title: "Two 10,000-row tables, a 4-million-row result: how JOINs fan out"
slug: sql-join-fan-out-cartesian-explosion
type: blog
product: none (teach)
keyword: sql join returns too many rows duplicates
meta_description: Missing join conditions and many-to-many keys multiply rows. How to detect fan-out, why SUM() goes wrong, and how to fix it with aggregation before joining.
related_content: series/join-kahan-atka-s1/ep02
status: draft
---

# Two 10,000-row tables, a 4-million-row result

Joining two 10,000-row tables should not produce millions of rows. Yet it does, and the query "works", right up until it times out or the totals are quietly wrong.

## Cause 1: the missing or partial join condition

```sql
SELECT * FROM orders o, shipments s;   -- no condition: every order x every shipment
```

10,000 x 10,000 is 100 million rows. A condition that matches only on a non-unique column behaves almost as badly.

## Cause 2: the many-to-many hidden in a key

You join `orders` to `order_items` on `order_id` (fine), then to `payments` on `order_id` (also fine). But an order with 3 items and 2 payments now yields **6 rows**, not 5. Each extra one-to-many join multiplies rows.

The query is correct SQL. The result is the cross product per order.

## The symptom nobody notices: wrong totals

```sql
SELECT o.order_id, SUM(i.amount) AS items_total, SUM(p.amount) AS paid
FROM orders o
JOIN order_items i ON i.order_id = o.order_id
JOIN payments    p ON p.order_id = o.order_id
GROUP BY o.order_id;
```

`items_total` is counted once per payment and `paid` once per item. The numbers are inflated, with no error. This is more dangerous than a timeout.

## How to detect fan-out

1. Compare `COUNT(*)` before and after each join. It should not grow when you add a lookup.
2. Check key uniqueness on the side you expect to be "one":
   ```sql
   SELECT order_id, COUNT(*) FROM payments GROUP BY order_id HAVING COUNT(*) > 1;
   ```
3. Look at the plan's row estimates versus actual rows between operators. A jump of orders of magnitude after a join is the fan-out.

## Fixes

- **Aggregate before you join.** Reduce each many-side to one row per key first:
  ```sql
  WITH i AS (SELECT order_id, SUM(amount) AS items_total FROM order_items GROUP BY order_id),
       p AS (SELECT order_id, SUM(amount) AS paid        FROM payments    GROUP BY order_id)
  SELECT o.order_id, i.items_total, p.paid
  FROM orders o
  LEFT JOIN i ON i.order_id = o.order_id
  LEFT JOIN p ON p.order_id = o.order_id;
  ```
- **Do not "fix" duplicates with `DISTINCT`.** It hides the multiplication and the sums are still wrong.
- **Declare keys.** A unique constraint documents which side is "one" and lets the optimizer reason about it.

## Takeaway

Treat every join as a statement about cardinality: one-to-one, one-to-many or many-to-many. If you cannot say which, check before you ship the report.
