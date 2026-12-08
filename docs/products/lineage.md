---
slug: lineage
name: Lineage
family: data
status: live-or-beta   # set from deployment state
one_liner: See how your SQL Server tables and stored procedures connect.
open_source: true
---

# Lineage by Noesis

**Headline:** Map your legacy database in one command.

**Problem (public copy):** Years of business logic live in stored procedures nobody fully understands, so every change is risky and new developers take months to ramp up.

**How it works**
1. Install the CLI from GitHub with uv (`noesis-lineage` is not on PyPI yet), then run `noesis-lineage scan` against your SQL Server. Nothing leaves your machine.
2. Open the interactive map of tables, views and procedures.
3. Click any procedure to see what it reads, writes and the business rules inside; share a read-only link if you choose.

**Key features**
- Local scan, no upload by default
- Reads / writes / calls / foreign-key edges
- Business rules extracted per procedure
- Search, schema clustering, export
- Self-contained HTML export; optional share links

**Who it's for:** developers, data engineers and IT teams on SQL Server; consultants doing audits and migrations.

**CTA:** Install free (open source) · View on GitHub.
