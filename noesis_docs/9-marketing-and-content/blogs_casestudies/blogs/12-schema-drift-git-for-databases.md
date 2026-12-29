---
title: "Schema drift: when production no longer matches what you reviewed"
slug: database-schema-drift-git-for-databases
type: blog
product: GitQL (Beta)
keyword: database schema drift detection version control
meta_description: Why database schemas drift from reviewed migrations, what it costs, and how a Git-style workflow (snapshot, diff, plan, drift check) addresses it.
related_content: apps/main-site/content/products/gitql.mdx
status: draft
verify_before_publish: GitQL is Beta. Confirm engines, commands and beta status against ../gitQL and gitql.mdx.
---

# Schema drift: when production no longer matches what you reviewed

Application code has branches, diffs and history. Database schemas often have a folder of numbered scripts and a hope that production matches them.

## How drift happens

- A hotfix applied directly in SSMS or pgAdmin "just this once"
- A migration that ran in staging but was edited before production
- A DBA index added for an incident and never written down
- Environments that were created at different times from different scripts

Drift is invisible until a deployment fails, or worse, succeeds differently than it did in staging.

## Scripts record what you *did*, not what *is*

Ordered migration tools (Flyway and Liquibase are the well-known ones) run a list of scripts that you write. That is a solid model. Its blind spot is the schema itself: it can tell you which scripts ran, not whether the live database still looks like the result.

## A different model: track the schema

The Git-style approach stores the **state** of the schema, one object per file, in version control:

1. **Snapshot** the live catalog into canonical SQL/YAML in a Git repository.
2. **Branch, diff and merge** like code. Diffs are per object (tables, columns, indexes, views, procedures), so formatting noise does not drown real changes.
3. **Plan**: generate a dependency-ordered migration with warnings before destructive steps, dry-run before anything executes.
4. **Check for drift** in CI: compare the live database to the committed schema and fail the pipeline if they differ.

That fourth step turns "I think production matches" into a build check.

## GitQL by Noesis

GitQL (currently **Beta**, free during the beta) implements this for PostgreSQL, MySQL, SQL Server and Oracle as a single binary with the same commands on each engine. Snapshot, diff, plan and drift only read catalog metadata; only `gitql apply` runs a plan, after you have reviewed it. Your schema history lives in your own Git repository, not on Noesis servers.

What is not there yet: **Hub mode**, which would capture DDL made directly on the server. It is in development.

## Pair it with lineage

GitQL tells you *how objects changed*. [Lineage](https://usenoesis.dev) tells you *what depends on them*. Use both before a risky change.

## Start small

Pick one non-critical database. Snapshot it, then run a drift check weekly for a month. The first result is usually educational.

---

*Interested in the beta? Join the waitlist at usenoesis.dev.*
