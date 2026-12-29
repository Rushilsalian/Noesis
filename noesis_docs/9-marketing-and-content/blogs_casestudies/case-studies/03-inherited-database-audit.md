---
title: "Auditing an inherited SQL Server database in a day, not a month"
slug: inherited-sql-server-audit-consultant
type: case-study (illustrative scenario)
product: Lineage
status: draft
---

> **Illustrative scenario, not a customer story.** The consultant and client are constructed. No time savings or results are claimed beyond what the steps themselves show.

# A consultant, a legacy database, and a two-week deadline

**Who.** An independent data consultant engaged to assess a mid-sized company's SQL Server before a migration. The database has several hundred tables and procedures, and the original developers left years ago.

## The challenge

The client wants three answers: What is in it? What is risky? What must be handled in the migration? The consultant cannot copy the client's schema to a third-party service, and the client's security team will not allow it.

## The approach

**1. Scan locally with a least-privilege login.** The client's DBA creates a login with `VIEW DEFINITION` only. The consultant runs a scan on a machine inside the client's network:

```bash
uvx noesis-lineage scan --server <host> --database <db> --user <reader> -o lineage.json
```

Nothing is uploaded; the output is a local file.

**2. Read the summary first.** Counts by object type, edge kinds, and, importantly, the list of modules that **failed or only partially parsed**. These are the modules to read by hand: dynamic SQL, encrypted modules, unsupported syntax.

**3. Find the load-bearing objects.** Which tables are read by the most procedures? Which procedures write to the most tables? Those are the migration's critical path.

**4. Find the orphans.** Tables with no readers and no writers in the parsed code are candidates for retirement, to be confirmed with the business (they may be used by reports or jobs outside the database).

**5. Trace the key reports upstream.** For each report view the client cares about, run an upstream impact trace to learn where its data comes from.

**6. Hand over an artefact.** Render a self-contained `lineage.html` for the client. It opens offline.

## What the consultant must still do by hand

- Review the `partial` and `failed` modules
- Check SSIS packages, SQL Agent jobs and triggers, which v1 does not cover
- Interview the people who run the reports

## Outcome

A defensible, reproducible inventory: what exists, how it connects, which parts the tool could not read, and a migration plan that starts from evidence rather than folklore.

## Takeaway

A map does not replace judgement, but it tells you where to apply it.
