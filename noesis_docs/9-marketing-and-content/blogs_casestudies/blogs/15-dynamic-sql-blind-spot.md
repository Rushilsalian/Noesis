---
title: "Dynamic SQL: where every static dependency tool goes blind (ours included)"
slug: dynamic-sql-dependency-analysis-limits
type: blog (honest limits)
product: Lineage
keyword: dynamic sql stored procedure dependencies
meta_description: Why EXEC and sp_executesql hide dependencies from static analysis, which cases can be parsed, and how to review the rest safely.
related_content: IDEAS.md "Legacy DB ka postmortem"
status: draft
---

# Dynamic SQL: where every static dependency tool goes blind

```sql
DECLARE @sql nvarchar(max) = N'SELECT * FROM ' + @tableName;
EXEC sp_executesql @sql;
```

Which table does this read? It depends on a value that exists only at run time. No tool that reads the code without running it can know.

## Three kinds of dynamic SQL

1. **A string literal:** `EXEC('SELECT ... FROM dbo.orders')`. The text is fixed, so it can be parsed like normal SQL.
2. **Literal plus parameters:** `sp_executesql N'... WHERE id = @id', N'@id int', @id = 5`. Still parseable, because the statement text is constant.
3. **Built at run time** from variables, table names or lookups. Not knowable statically.

## How Lineage by Noesis treats them

The scan parses cases 1 and 2. Anything built at run time is marked **`partial`** with a `dynamic_sql` issue; the static parts of the module are still reported. SQL is never executed. The viewer lists partial and failed modules so you can see where the map has gaps.

A `partial` result is information, not failure: it says "a human must read this one".

## Reviewing the unknowns

- Search the module for what feeds the variable. Is it from a whitelist table or from user input?
- List the possible values by checking callers.
- If table names come from input, ask whether that is safe at all: it is also an injection risk. Use `QUOTENAME()` and a whitelist.
- Prefer rewriting to static SQL where the set of tables is small.

## Related blind spots

Encrypted modules (`WITH ENCRYPTION`) cannot be read. Triggers, SSIS packages and SQL Agent jobs are not covered in v1. Know the edges of your map.

## Takeaway

Trust a dependency map in proportion to how much of the code it could parse, and check the part it could not.
