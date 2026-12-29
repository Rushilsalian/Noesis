---
title: "Catching missing cross-database dependencies before they break production"
slug: catching-missing-cross-database-dependencies
type: case-study
product: Lineage
basis: Real write-up already published (apps/main-site/content/case-studies.ts, cs-001, 2026-12-09). Long-form expansion only; no new facts added.
status: draft
---

# Catching missing cross-database dependencies before they break production

**Summary.** A deployment passed testing, but a stored procedure referenced another database that existed in UAT and was missing in production. The reference sat on a rarely used code path, so deployment checks and smoke tests looked clean until an edge case triggered it.

## The situation

A SQL Server environment, a normal release process, green checks. The procedure's reference to a second database was not on the application's regular execution path. Production was missing that database; UAT had it.

## Why it was hard to catch

1. **Hidden cross-database dependencies.** SQL Server references do not always fail at deployment time, even when the target database is missing (deferred name resolution).
2. **Environment drift.** UAT and production had different objects, synonyms or linked references, an unnoticed gap.
3. **Dormant code paths.** Branches that run rarely are not covered by smoke tests.

## The approach: dependency lineage

Lineage maps which objects read, write or call one another, including references that point to other databases (shown as external stubs). Teams can:

- **Verify connections across environments**, finding cross-database references present in UAT and absent in production
- **Surface unreferenced objects**, separating genuinely unused objects from dormant dependencies
- **Detect dependency anomalies early**, flagging unresolved references before they become incidents

A practical routine: scan UAT and production with the same options, then compare the external references each procedure reports.

## The outcome

Instead of relying only on deployment success and smoke tests, the team gets a clearer picture of the dependency landscape before release. Hidden references become visible, mismatches can be investigated earlier, and release decisions are better informed.

## Takeaway

A successful deployment is not the same as a safe deployment. Understanding database dependencies before release prevents hidden cross-database references from turning into production failures.

**Where it was shared:** Medium, X and LinkedIn (links in `case-studies.ts`).

*Lineage by Noesis is free and open source. `uvx noesis-lineage scan --help`.*
