---
title: "Catching schema drift in CI before the release does"
slug: schema-drift-caught-in-ci-scenario
type: case-study (illustrative scenario)
product: GitQL (Beta)
status: draft
verify_before_publish: GitQL is Beta; confirm command names and CI behaviour against ../gitQL.
---

> **Illustrative scenario, not a customer story.** GitQL is in beta; this shows an intended workflow, not a production result.

# Production had an index staging did not

**Who.** A platform team running PostgreSQL in staging and production, with migrations reviewed in pull requests.

## The situation

During an incident, an engineer added an index directly in production. It helped, and nobody wrote a migration. Months later, a release that assumed the reviewed schema behaves differently in production than in staging.

## The approach

1. **Snapshot** production's schema into a Git repository with `gitql init`, adding the database as a target and committing. Objects are stored as canonical SQL/YAML.
2. **Review the diff** against the committed baseline. The out-of-band index shows up as an object-level difference, not a line-noise diff.
3. **Decide**: adopt it (commit it) or remove it, through a normal reviewed change.
4. **Add a drift check to CI**: `gitql drift` compares the live database to the committed schema and can fail the pipeline when they differ.
5. **Plan and review** the next change as a dependency-ordered migration with warnings, dry-run before apply.

## What GitQL does and does not do here

- Snapshot, diff, plan and drift **read catalog metadata only**; only `gitql apply` executes a reviewed plan.
- Capturing changes **as they happen** on the server (Hub mode) is still in development. Today, drift is detected at check time.

## Outcome

The surprise becomes a scheduled check. Production and the reviewed schema are compared by a machine every time.

## Takeaway

If production can change without a pull request, assume it has.

*Related: blog 12, "Schema drift: when production no longer matches what you reviewed".*
