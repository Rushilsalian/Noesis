---
title: "The trigger nobody remembers: finding hidden writes in your database"
slug: hidden-writes-database-triggers
type: blog
product: Lineage (with honest limits)
keyword: sql server trigger hidden writes find
meta_description: Triggers modify data without appearing in any procedure's code. How to inventory them with catalog queries, why they surprise teams, and what to do about them.
related_content: IDEAS.md "Legacy DB ka postmortem"
status: draft
---

# The trigger nobody remembers

A procedure inserts one row into `orders`. Somehow `audit_log`, `inventory` and `customer_stats` also change. No line in the procedure writes to them. A trigger on `orders` does, and the person who wrote it left years ago.

## Why triggers surprise people

- They run **implicitly**, so reading the calling code never shows them.
- They can cascade: a trigger's write fires another trigger.
- They affect bulk operations in ways row-by-row tests miss.

## Inventory them (SQL Server)

```sql
SELECT OBJECT_SCHEMA_NAME(t.parent_id) AS schema_name,
       OBJECT_NAME(t.parent_id)        AS table_name,
       t.name AS trigger_name, t.is_disabled, t.is_instead_of_trigger,
       OBJECT_DEFINITION(t.object_id)  AS definition
FROM sys.triggers t
WHERE t.parent_class = 1;
```

PostgreSQL: query `pg_trigger` (exclude internal triggers with `NOT tgisinternal`) and read the trigger function with `pg_get_functiondef`.

## What our tool does and does not cover

From version 0.3.0, [Lineage by Noesis](/products/lineage) maps table and view triggers in SQL Server and PostgreSQL: which table fires each one, whether it is enabled, and what it writes. DDL and logon triggers, and triggers in MySQL or Oracle, are not covered, so keep the catalog query above for those.

## What to do with the list

1. Read each one. Document what it does and why.
2. Disable-test in a non-production copy: what breaks?
3. Decide: keep and document, or move the logic into explicit application or procedure code.
4. Add the trigger list to your onboarding notes.

## Takeaway

Implicit behaviour is where legacy systems hide. Make it explicit.
