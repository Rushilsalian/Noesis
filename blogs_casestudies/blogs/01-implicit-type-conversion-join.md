---
title: "Same JOIN, 3 orders of magnitude slower: the implicit type conversion trap"
slug: implicit-type-conversion-sql-server-join
type: blog
product: Lineage (soft mention)
keyword: sql server implicit conversion slow join
meta_description: Both columns are indexed, yet the JOIN scans. How CONVERT_IMPLICIT silently kills an index seek in SQL Server and MySQL, how to spot it, and how to fix it.
related_content: series/join-kahan-atka-s1/ep01
status: draft
---

# Same JOIN, three orders of magnitude slower: the implicit type conversion trap

You have an index on both join columns. The query is still slow. The execution plan shows an **Index Scan** where you expected a **Seek**. Nothing in the SQL looks wrong.

The cause is often one line you never wrote: a type mismatch between the two columns.

## The setup

```sql
CREATE TABLE users  (user_id varchar(20) NOT NULL PRIMARY KEY, name varchar(50));
CREATE TABLE orders (order_id int IDENTITY PRIMARY KEY, user_id int NOT NULL, amount int);
CREATE INDEX ix_orders_user ON orders(user_id);

SELECT u.name, SUM(o.amount)
FROM orders o
JOIN users u ON u.user_id = o.user_id
WHERE o.user_id = 42
GROUP BY u.name;
```

`orders.user_id` is `int`. `users.user_id` is `varchar`. Someone, years ago, stored numeric ids as text. It passes code review because the SQL reads fine.

## What the engine does

In SQL Server, when two different types are compared, the type with **lower data type precedence is converted to the higher one**. `int` outranks `varchar`, so the **varchar side is converted**, row by row.

That conversion is a function applied to a column. An index is sorted by the stored value, not by the result of a function, so the engine cannot seek into it. It reads the whole index and converts as it goes.

In the actual execution plan this appears as `CONVERT_IMPLICIT`, often with a yellow warning triangle on the operator.

## How to spot it

1. Capture the **actual** execution plan (SSMS: *Include Actual Execution Plan*).
2. Look for a scan where you expect a seek, then open the operator tooltip and the plan XML.
3. Search for `CONVERT_IMPLICIT` and read which column it wraps. The wrapped column is the one that lost its index.
4. Run `SET STATISTICS IO, TIME ON;` and compare logical reads before and after your fix. Quote your own numbers, not ours.

## Fixes, best first

1. **Make the types match.** `ALTER TABLE ... ALTER COLUMN` to the correct type. This is the real fix.
2. **Cast the side that does not need its index**, as a stopgap:
   ```sql
   ON u.user_id = CAST(o.user_id AS varchar(20))
   ```
   Be careful: casting an int to text changes meaning if the text values have leading zeros (`'042'`).
3. **Check stored procedure and application parameters.** A parameter declared with the wrong type causes the same conversion against an otherwise correct column. In SQL Server, an `nvarchar` parameter compared with an indexed `varchar` column under a SQL collation can convert the column and lose the seek.

## It depends on your database

- **SQL Server:** the lower-precedence side is converted, as above.
- **MySQL:** comparing a string column with a number converts the string to a number, so the string column's index is not used for that comparison.
- **PostgreSQL:** `int = varchar` is an error (no such operator), so this exact bug cannot happen silently. You hit it when you add an explicit cast on a column instead.

Do not generalise this to "every database". Readers will correct you.

## Finding it before the incident

Type mismatches are invisible in a diff. Looking at both tables' column types side by side shows them immediately. In a large legacy schema, opening the two tables in a lineage view makes the comparison quick, because the catalog scan records each column's data type. (Lineage by Noesis shows the types; it does not read execution plans and does not flag join mismatches for you.)

## Checklist

- [ ] Join columns have identical types and collations
- [ ] Parameters match column types
- [ ] No functions wrapped around indexed columns in `WHERE` or `ON`
- [ ] Plans reviewed for `CONVERT_IMPLICIT` after schema changes

---

*Lineage by Noesis is free and open source (Apache-2.0). `uvx noesis-lineage scan --help` runs entirely on your machine.*
