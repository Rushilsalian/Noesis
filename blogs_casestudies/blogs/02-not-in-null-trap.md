---
title: "NOT IN returned zero rows. The NULL trap explained"
slug: sql-not-in-null-trap
type: blog
product: none (teach)
keyword: sql not in returns no rows null
meta_description: Why NOT IN with a subquery returns nothing the moment one value is NULL, with three-valued logic explained simply and the NOT EXISTS fix.
related_content: series/join-kahan-atka-s1/ep05
status: draft
---

# NOT IN returned zero rows. The NULL trap explained

You want customers who never placed an order:

```sql
SELECT * FROM customers
WHERE customer_id NOT IN (SELECT customer_id FROM orders);
```

It returns **zero rows**, though you know such customers exist. The data is fine. One row in `orders` has `customer_id = NULL`.

## Three-valued logic in one minute

SQL comparisons produce `TRUE`, `FALSE` or `UNKNOWN`. Anything compared with `NULL` is `UNKNOWN`, not `FALSE`.

`x NOT IN (1, 2, NULL)` expands to:

```
x <> 1 AND x <> 2 AND x <> NULL
```

The last term is `UNKNOWN`. `TRUE AND TRUE AND UNKNOWN` is `UNKNOWN`, and `WHERE` keeps only `TRUE`. So no row ever qualifies.

Reproduce it on a throwaway database:

```sql
SELECT 'kept' WHERE 5 NOT IN (1, 2, 3);        -- returns a row
SELECT 'kept' WHERE 5 NOT IN (1, 2, NULL);     -- returns nothing
```

## The fixes

**Prefer `NOT EXISTS`.** It tests for the presence of a matching row and is not poisoned by NULLs:

```sql
SELECT c.*
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id
);
```

**Or filter the NULLs out** of the subquery (`WHERE customer_id IS NOT NULL`). This works, but you must remember it every time.

**Or use an anti-join** (`LEFT JOIN ... WHERE o.customer_id IS NULL`). Make sure you test a column that is non-null in the joined table, or you will confuse missing rows with NULL values.

## Why it appears later, not on day one

The query works until the first NULL arrives: an import, a nullable foreign key, a soft-deleted row. It then fails silently, which is worse than failing loudly. A report simply goes empty.

## Prevention

- Make foreign key columns `NOT NULL` when the business rule says so.
- Use `NOT EXISTS` as the default pattern for "rows with no match".
- Add one test with a NULL in the subquery data.

This behaviour is standard SQL and applies to SQL Server, PostgreSQL and MySQL alike.
