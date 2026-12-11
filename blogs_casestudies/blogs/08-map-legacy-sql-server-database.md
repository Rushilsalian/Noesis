---
title: "How to map a legacy SQL Server database in one command"
slug: map-legacy-sql-server-database-lineage
type: blog
product: Lineage
keyword: sql server stored procedure dependency map
meta_description: A practical guide to understanding an inherited SQL Server or PostgreSQL database: scan the catalog locally, explore reads, writes and calls, and trace impact before you change anything.
related_content: series/legacy-ka-bhoot, reels/04-lineage-2000-line-procedure
status: draft
verify_before_publish: install command and PyPI package state
---

# How to map a legacy SQL Server database in one command

You inherit a database. There are hundreds of tables, a few hundred procedures, and nobody who wrote them is around. Where do you start?

## The manual way, and why it fails

You can query `sys.sql_expression_dependencies` or search `sys.sql_modules` for a table name. It works for one object. It does not scale: dependencies miss dynamic references, text search finds comments and substrings, and you cannot see the whole picture.

## Scan it locally

Lineage by Noesis reads your database's **catalog views** (read-only), parses each procedure, view and function, and writes a `lineage.json`.

```bash
# SQL Server
uvx noesis-lineage scan --server myserver --database Sales --user report_reader -o lineage.json

# PostgreSQL
uvx noesis-lineage scan --dialect postgres --server db.example.com --database sales \
  --user reader --sslmode require -o lineage.json

# Build a self-contained, offline viewer
uvx noesis-lineage render -i lineage.json -o lineage.html
```

Open `lineage.html` in a browser. Nothing is uploaded: `scan` and `render` never touch the network, other than the connection to your own database.

## What you get

- **Reads, writes, calls and foreign keys** between tables, views, functions and procedures
- **Business rules per procedure**: the `WHERE` filters, joins and aggregations inside each one
- **Column-level lineage** where it can be parsed
- **Search, schema clustering and export** for large schemas
- A **`parseStatus`** (`ok`, `partial`, `failed`) on every module, so you know where to be careful

## Three questions to answer in your first hour

1. **What is the blast radius of this table?** Trace it downstream.
2. **Where does this report's data come from?** Trace the view upstream.
3. **Which procedures write to this table?** Often a surprise.

```bash
uvx noesis-lineage impact sales.orders --column OrderDate --direction down
uvx noesis-lineage impact dbo.report_v --direction up
```

## Permissions: ask for less than you think

On SQL Server the scan needs `VIEW DEFINITION` (and `VIEW DATABASE STATE` only for `--row-counts`). `db_datareader` is not required. On PostgreSQL, any login that can connect works, because the scan reads `pg_catalog`. Nothing is written to the scanned database.

## Limits you should know about

Honesty builds trust, so here they are:

- **Dynamic SQL** is parsed only when it is a string literal. Anything built at run time is marked `partial`.
- **Encrypted modules** cannot be read.
- **Triggers**, SSIS packages and SQL Agent jobs are not covered in v1.
- Some T-SQL (for example full-text predicates) is reported as a parse issue on that module.

The viewer lists the modules it could not fully parse, which is itself useful: those are your riskiest objects.

## Next step

Before your next change, run `impact` instead of guessing. Then share the findings with your team as an HTML file, not a screenshot.

---

*Lineage by Noesis is free and open source (Apache-2.0). Drop a `lineage.json` on [app.usenoesis.dev/lineage](https://app.usenoesis.dev/lineage); it is read in your browser and never uploaded.*
