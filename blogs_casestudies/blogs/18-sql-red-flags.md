---
title: "Six SQL red flags you can spot in ten seconds"
slug: sql-red-flags-code-review
type: blog (short, high-share)
product: none
keyword: sql code review checklist red flags
meta_description: SELECT * in views, NOLOCK everywhere, functions on indexed columns, DISTINCT hiding duplicates, OR in joins and ORDER BY in views: why each is a smell and what to check.
related_content: IDEAS.md "SQL red flag, 10 second mein"
status: draft
---

# Six SQL red flags you can spot in ten seconds

Smells, not laws: each deserves a question, not an automatic rewrite.

## 1. `SELECT *` in a view
A new column in the base table silently changes the view's shape and breaks consumers (SQL Server also keeps the old column list until the view is refreshed). **Ask:** which columns do consumers need? List them.

## 2. `NOLOCK` everywhere
It permits dirty and inconsistent reads, including missing or double-counted rows. It is often used to hide blocking. **Ask:** why is it blocking? Consider row-versioning isolation instead.

## 3. A function on a column in `WHERE`
`WHERE YEAR(order_date) = 2026` cannot use an index seek on `order_date`. **Rewrite:** `WHERE order_date >= '2026-01-01' AND order_date < '2027-01-01'`.

## 4. `DISTINCT` to hide duplicates
If a join duplicates rows, `DISTINCT` hides the symptom and aggregates may still be wrong. **Ask:** why are there duplicates? Fix the join's cardinality.

## 5. `OR` inside `ON`
`ON a.x = b.x OR a.y = b.y` often prevents efficient join strategies. **Consider:** two joins combined with `UNION ALL`, and test with real data.

## 6. `ORDER BY` in a view
Not guaranteed to order the final result in standard SQL; in SQL Server it requires `TOP` and is easy to misread. **Do:** order in the query that uses the view.

## Using this list

Put it in your PR template. Each item should lead to a question the author can answer in one sentence. Measure before you "optimise": the plan decides, not the smell.
