# Series: "JOIN kahan atka?" (Where does the JOIN get stuck?)

A recurring detective series. Each episode is one real way a SQL JOIN gets slow, wrong or stuck, solved like a case: **Mystery → Reveal → Fix**. Same anonymous founder, same back-of-head framing as the launch reels (see `../../README.md` for the shot codes).

**Why a separate series:** the launch reels sell Noesis. This series teaches, and earns the follow from developers and data engineers who will later need Lineage or Embed. The product is mentioned in at most one line per episode, and only where the link is real.

## Two seasons

| # | File | Case | Source |
|---|---|---|---|
| **Season 1: The classics** | | | |
| 01 | [ep01-implicit-type-cast.md](ep01-implicit-type-cast.md) | INT vs VARCHAR join, the silent index killer | Classic |
| 02 | [ep02-cartesian-explosion.md](ep02-cartesian-explosion.md) | 10,000-row tables, 4 million-row result | Classic |
| 03 | [ep03-stale-statistics.md](ep03-stale-statistics.md) | Fine yesterday, 10 minutes today | Classic |
| 04 | [ep04-locking-blocking.md](ep04-locking-blocking.md) | 0% CPU, query still stuck | Classic |
| 05 | [ep05-not-in-null-trap.md](ep05-not-in-null-trap.md) | NOT IN returns zero rows | Classic |
| **Season 2: Humare apne cases (from the Noesis codebase)** | | | |
| 06 | [ep06-12abc-equals-12.md](ep06-12abc-equals-12.md) | MySQL says `'12abc' = 12` | `packages/query-engine/src/compiler/dialects.ts` |
| 07 | [ep07-acme-equals-ACME.md](ep07-acme-equals-ACME.md) | `'acme' = 'ACME '` in the tenant filter | same file |
| 08 | [ep08-tenant-first-index.md](ep08-tenant-first-index.md) | Why our demo index is `(tenant_id, order_date)` | `supabase/migrations/20261202000300_noesis_demo_data.sql` |
| 09 | [ep09-guardrails.md](ep09-guardrails.md) | What Embed does when your JOIN explodes | `packages/query-engine/src/connectors/{postgres,mssql}.ts` |
| 10 | [ep10-not-the-join-the-connect.md](ep10-not-the-join-the-connect.md) | Test "timed out", but it never reached the query | `docs/handoffs/phase-4.5-handoff.md` |
| 11 | [ep11-query-fast-page-slow.md](ep11-query-fast-page-slow.md) | Every query fast, page still ~1 s | `docs/handoffs/phase-4.5-handoff.md` |

Post Season 1 as a run (for example Mon/Wed/Fri), then Season 2. Each episode teases the next in its last line, so if you change the order, change the tease.

## Recurring format

| Part | Time | What happens |
|---|---|---|
| Mystery | 0–3 s | The symptom as a claim, with a number. Card is up from frame 1. |
| Stakes | 3–8 s | Why it hurts (timeout, wrong data, angry finance team). |
| Reveal | ~8–25 s | Execution plan / lock view / result on screen. One idea per beat. |
| Fix | ~25–40 s | The fix, then when *not* to use the shortcut. |
| Noesis line | optional, 1 beat | Only where the link is true (see each episode's notes). |
| Tease | last beat | "Agla episode: …" + follow. |

**Recurring sting:** a 0.5 s title card **JOIN KAHAN ATKA? · EP 0X** after the hook (after beat 1). Same sound every episode.

**Length:** 40–50 s (all 11 scripts time at 40–49 s at 165 wpm). Slightly longer than the launch reels on purpose, because this content gets saved. If a cut runs over 60 s, split the Fix into a part 2.

## Demo rules (important)

1. **Every number on screen must come from a demo you actually ran.** The scripts use the figures from the series brief (15 s vs 5 ms, 4 million rows, 10 minutes). Build the demo, measure, and **say your own numbers** if they differ. Each episode's *Demo setup* shows how to reproduce it.
2. Use a throwaway local database, never a customer's, and never the shared Supabase project.
3. Show real execution plans (SSMS "Include Actual Execution Plan", `SET STATISTICS IO, TIME ON`, or Postgres `EXPLAIN (ANALYZE, BUFFERS)`). Zoom on the one operator that matters.
4. Say which database the episode is about. Several of these behave differently in SQL Server, PostgreSQL and MySQL, and devs **will** comment if you generalise. The *Accuracy notes* in each file cover this.

## Season 2 honesty rules

These come from our own code and handoffs, so they are the most credible episodes we have. Keep them that way:
- Say "humne pakda / humne design kiya" only for things the code or handoffs show. Each episode cites its source file.
- Ep 11 is **not fixed yet** (it is on the Phase 5 perf list), and the script says so. Update it when it is fixed, with real before/after numbers.
- Don't show internal secrets, hostnames, workspace ids or customer data. Use the demo tenant data only.

## Pending case (do not shoot yet)

**NVARCHAR parameter vs VARCHAR column (SQL Server).** In `packages/query-engine/src/connectors/mssql.ts`, parameters are bound with `req.input(name, value)` and no explicit type. The `mssql` driver sends JS strings as `NVARCHAR`. Against an indexed `VARCHAR` tenant column with a SQL collation, SQL Server converts the *column* (CONVERT_IMPLICIT), which can turn a seek into a scan. That is Episode 1 in our own engine. It is **not verified**: nobody has measured it or looked at the plan. Check the plan on a SQL Server demo first, fix it if real, and then it becomes the strongest Season 2 episode ("humare engine mein bhi Episode 1 tha").
