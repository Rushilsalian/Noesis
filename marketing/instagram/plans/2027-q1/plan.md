# @noesis.18: 90-day plan, 2027-01-05 to 2027-04-29

Generated from `posts.py` by `build_plan.py`. Edit `posts.py`, then rerun.

## What changed on main (2026-12-25 merge)

- Lineage CLI 0.3.0: **triggers** (SQL Server + PostgreSQL, `fires` edges), `diff --fail-on` for CI, `merge`, `unused`, `scan-files` (tsql/postgres/mysql/oracle/snowflake/ansi), `scan-dbt`, 200,000-object scans in bounded time.
- SQL Server installs now need the extra: `uvx --from 'noesis-lineage[mssql]' noesis-lineage scan`.
- `noesis-lineage-mcp` 0.2.1 on PyPI. Lineage app live at lineage.usenoesis.dev (free tier: 3 hosted scans/month, 1 datasource).
- 20 SEO guides on usenoesis.dev/guides. Dark technical redesign of the site.
- Not marketed yet: VS Code extension (not on Marketplace/Open VSX), Ask Noesis assistant (flag off in prod).

## Decisions

- **Reels only.** Carousels met the section 9 drop rule (C1 11, C2 9, C3 6 reach, 0 keyword comments).
- **PostZen Free counts posts by the month they are created (20).** Created in batches: Dec 25 q01-q07, Jan 1 q08-q27, Feb 1 q28-q47, Mar 1 q48-q66. Videos: `media/2027-q1/`, renderer: `render.py`.
- **4 reels a week** in PostZen: Tue and Sat 09:30 IST (best measured slot, Tue 04:00 UTC), Thu and Sun 19:30 IST (control). 16 to 17 a month, leaving 3 to 4 of the 20-post cap for re-cuts.
- **Mix:** 28 SQL tips (reach, from the guides), 17 Lineage, 11 Embed, 10 GitQL. Every reel ends on one keyword ask (LINEAGE / EMBED / GITQL automations already live).
- **Voice:** "we", never "I". Illustrative numbers are flagged in the caption.
- **Hooks:** all 66 score 50 or more on `hookscore.py`; all 66 scripts loop back to the hook (`beats.py`).
- **Render:** ≤6-word hook card at frame 1; a new frame every ≤3 s; Kokoro VO + original bed; burned-in captions.
- Founder reels and stories stay manual and don't count against the cap.

## December and early January cleanup

| Post | When (IST) | Action | Why |
|---|---|---|---|
| R6 | Sat 12-26 18:30 | Keep, caption "I'll" → "we'll" | |
| C5 | Sun 12-27 18:30 | Delete | Carousel drop rule |
| R7 | Tue 12-29 19:30 | Delete | Repeats R2's 23-object result |
| C6 | Wed 12-30 19:30 | Delete | Now wrong: says triggers aren't covered |
| R8 | Sat 01-02 18:30 | Keep, caption "I'll" → "we'll" | |
| C7 | Sun 01-03 18:30 | Delete | Install command out of date (needs `[mssql]`), carousel drop rule |
| LINEAGE DM | Automation | Update install line to `uvx --from 'noesis-lineage[mssql]' noesis-lineage --help`, add lineage.usenoesis.dev | 0.3.0 install change |

Posts per calendar month after this: Dec 10, Jan 17, Feb 16, Mar 17, Apr 17. Each month stays at or under 20.

## Review rules (unchanged from the 2026-12-07 plan, section 9)

Baseline is the median reach of the last 6. Keep a pillar when 2 of its last 3 reach 1.3x baseline. Change the hook (not the topic) when the 3-second hold is in the bottom third. Drop a pillar after 3 posts in a row under 0.7x baseline with no keyword comments. Swap queued reels within the month, not the cap.


## 2027-01 (16 reels)

| # | Date | IST | Pillar | Hook | Ask |
|---|---|---|---|---|---|
| q01 | Tue 2027-01-05 | 09:30 | sql | NOT IN returned zero rows. One NULL did it. | LINEAGE |
| q02 | Thu 2027-01-07 | 19:30 | lineage | Lineage 0.3.0 maps your hidden trigger writes. | LINEAGE |
| q03 | Sat 2027-01-09 | 09:30 | embed | Tenant 42 becomes 43 in your URL. No hack needed. | EMBED |
| q04 | Sun 2027-01-10 | 19:30 | sql | sp_rename renamed the column. Your views didn't hear. | LINEAGE |
| q05 | Tue 2027-01-12 | 09:30 | sql | Your JOIN returned 4x the rows. Your SUM believed it. | LINEAGE |
| q06 | Thu 2027-01-14 | 19:30 | gitql | Your diff shows 400 changed lines. Three of them matter. | GITQL |
| q07 | Sat 2027-01-16 | 09:30 | sql | Both columns are indexed. The JOIN still scans. | LINEAGE |
| q08 | Sun 2027-01-17 | 19:30 | lineage | Exit code 1: you just deleted something still in use. | LINEAGE |
| q09 | Tue 2027-01-19 | 09:30 | sql | Query hangs at 0% CPU? It's not working, it's waiting. | LINEAGE |
| q10 | Thu 2027-01-21 | 19:30 | embed | 12,34,567. Your dashboard says 1,234,567. | EMBED |
| q11 | Sat 2027-01-23 | 09:30 | sql | Same query, 10x slower today, and you didn't change it. | LINEAGE |
| q12 | Sun 2027-01-24 | 19:30 | lineage | No database connection? You still get lineage, in 6 dialects. | LINEAGE |
| q13 | Tue 2027-01-26 | 09:30 | sql | A varchar with no length stores 1 character. Yours too. | LINEAGE |
| q14 | Thu 2027-01-28 | 19:30 | gitql | Prod schema changed at 2am. Nobody reviewed it. Did you? | GITQL |
| q15 | Sat 2027-01-30 | 09:30 | sql | SELECT 1/2 returns 0. Your percentages are wrong. | LINEAGE |
| q16 | Sun 2027-01-31 | 19:30 | lineage | Find tables nobody uses in your SQL Server. One command. | LINEAGE |

## 2027-02 (16 reels)

| # | Date | IST | Pillar | Hook | Ask |
|---|---|---|---|---|---|
| q17 | Tue 2027-02-02 | 09:30 | sql | 'Ann' + NULL is NULL, not 'Ann'. Check your names. | LINEAGE |
| q18 | Thu 2027-02-04 | 19:30 | lineage | Rename one column. 7 objects break. Know which first. | LINEAGE |
| q19 | Sat 2027-02-06 | 09:30 | embed | 2 customers, 1 cache key: you served the wrong chart. | EMBED |
| q20 | Sun 2027-02-07 | 19:30 | sql | WHERE YEAR(OrderDate) = 2026 skips your index. | LINEAGE |
| q21 | Tue 2027-02-09 | 09:30 | gitql | Before you drop 1 column, GitQL warns you. | GITQL |
| q22 | Thu 2027-02-11 | 19:30 | sql | COUNT(email) said 900. You have 1,000 customers. | LINEAGE |
| q23 | Sat 2027-02-13 | 09:30 | lineage | AI wrote your migration in 30 seconds. It never checked what breaks. | LINEAGE |
| q24 | Sun 2027-02-14 | 19:30 | sql | Add 1 column. SELECT * in your view still won't show it. | LINEAGE |
| q25 | Tue 2027-02-16 | 09:30 | embed | Building dashboards in-house? Charts aren't what costs you. | EMBED |
| q26 | Thu 2027-02-18 | 19:30 | sql | BETWEEN missed 1 full day of your orders. The 31st. | LINEAGE |
| q27 | Sat 2027-02-20 | 09:30 | gitql | Who added this index? 1 command shows you, not Slack. | GITQL |
| q28 | Sun 2027-02-21 | 19:30 | lineage | 200,000 objects. One scan. Bounded time. | LINEAGE |
| q29 | Tue 2027-02-23 | 09:30 | sql | NOLOCK counted your rows twice. Still want it fast? | LINEAGE |
| q30 | Thu 2027-02-25 | 19:30 | embed | Send the dashboard every Monday, without writing a cron. | EMBED |
| q31 | Sat 2027-02-27 | 09:30 | sql | ISNULL cut your text to two characters. | LINEAGE |
| q32 | Sun 2027-02-28 | 19:30 | lineage | Lineage now has an app. Free tier included. | LINEAGE |

## 2027-03 (17 reels)

| # | Date | IST | Pillar | Hook | Ask |
|---|---|---|---|---|---|
| q33 | Tue 2027-03-02 | 09:30 | sql | NULL = NULL isn't true. Your join just lost 2 rows. | LINEAGE |
| q34 | Thu 2027-03-04 | 19:30 | gitql | Oracle schema diff. No Instant Client install. | GITQL |
| q35 | Sat 2027-03-06 | 09:30 | lineage | Who earns commission? 1 HAVING clause you never documented. | LINEAGE |
| q36 | Sun 2027-03-07 | 19:30 | sql | ORDER BY in your view? SQL Server won't keep it. | LINEAGE |
| q37 | Tue 2027-03-09 | 09:30 | embed | Describe your dashboard in 1 sentence. Edit the draft. | EMBED |
| q38 | Thu 2027-03-11 | 19:30 | sql | sp_depends is deprecated. Here's what replaced it. | LINEAGE |
| q39 | Sat 2027-03-13 | 09:30 | lineage | 3 databases, 1 map. No more guessing cross-database calls. | LINEAGE |
| q40 | Sun 2027-03-14 | 19:30 | gitql | Branch your schema like code. 0 hand-written migration scripts. | GITQL |
| q41 | Tue 2027-03-16 | 09:30 | sql | DISTINCT hid your duplicates. Your SUM is still 2x wrong. | LINEAGE |
| q42 | Thu 2027-03-18 | 19:30 | lineage | Server names in your lineage file? Not unless you ask. | LINEAGE |
| q43 | Sat 2027-03-20 | 09:30 | sql | Your procs don't write this table. It still changes. | LINEAGE |
| q44 | Sun 2027-03-21 | 19:30 | embed | Claude writes your embed token route. You review 1 file. | EMBED |
| q45 | Tue 2027-03-23 | 09:30 | sql | Dynamic SQL is 1 blind spot no static tool sees. Not even ours. | LINEAGE |
| q46 | Thu 2027-03-25 | 19:30 | gitql | Nothing runs until you type apply. | GITQL |
| q47 | Sat 2027-03-27 | 09:30 | sql | Never trust 'unused' stats after a restart. Yours reset Tuesday. | LINEAGE |
| q48 | Sun 2027-03-28 | 19:30 | lineage | Open your lineage map with 0 network access. Still works. | LINEAGE |
| q49 | Tue 2027-03-30 | 09:30 | sql | OR in your JOIN turned 1 seek into a scan. | LINEAGE |

## 2027-04 (17 reels)

| # | Date | IST | Pillar | Hook | Ask |
|---|---|---|---|---|---|
| q50 | Thu 2027-04-01 | 19:30 | embed | Every embeddable dataset needs 1 column. No exceptions. | EMBED |
| q51 | Sat 2027-04-03 | 09:30 | sql | Inherited a database nobody documented? Start here. | LINEAGE |
| q52 | Sun 2027-04-04 | 19:30 | lineage | 2 statuses you should never ignore: partial and failed. | LINEAGE |
| q53 | Tue 2027-04-06 | 09:30 | gitql | Never send us your schema history. It stays in your Git repo. | GITQL |
| q54 | Thu 2027-04-08 | 19:30 | sql | This procedure is WITH ENCRYPTION. Nobody can read it. | LINEAGE |
| q55 | Sat 2027-04-10 | 09:30 | lineage | Stop guessing where report numbers come from. Trace 1 column up. | LINEAGE |
| q56 | Sun 2027-04-11 | 19:30 | embed | 6 databases, read-only by default. Writes never persist. | EMBED |
| q57 | Tue 2027-04-13 | 09:30 | sql | Six SQL red flags you can spot in seconds. | LINEAGE |
| q58 | Thu 2027-04-15 | 19:30 | lineage | Got a dbt project? You get lineage for it too, free. | LINEAGE |
| q59 | Sat 2027-04-17 | 09:30 | gitql | Same commands on 4 databases. Learn 1 tool, not 4. | GITQL |
| q60 | Sun 2027-04-18 | 19:30 | sql | Edit 1 PostgreSQL trigger function. You just changed 50 tables. | LINEAGE |
| q61 | Tue 2027-04-20 | 09:30 | embed | A logo isn't white-label. 3 things your customers actually notice. | EMBED |
| q62 | Thu 2027-04-22 | 19:30 | lineage | We compared 4 open-source lineage tools. Including ours. | LINEAGE |
| q63 | Sat 2027-04-24 | 09:30 | sql | 1 open transaction blocked your whole app. | LINEAGE |
| q64 | Sun 2027-04-25 | 19:30 | gitql | Undo 1 schema change without writing the rollback yourself. | GITQL |
| q65 | Tue 2027-04-27 | 09:30 | lineage | It uploads nothing. Don't trust us, check the 1 command that can. | LINEAGE |
| q66 | Thu 2027-04-29 | 19:30 | embed | Customer dashboards inside your SaaS. Start free. | EMBED |

## Scripts and captions

### q01 · Tue 2027-01-05 09:30 IST · sql

| Card | Voiceover |
|---|---|
| NOT IN → 0 rows | NOT IN returned zero rows. One NULL did it. |
| x NOT IN (1, 2, NULL) | If the subquery has a single NULL, every comparison becomes unknown. |
| unknown ≠ true | Unknown isn't true, so no row passes the filter. |
| use NOT EXISTS | Use NOT EXISTS instead. It ignores the NULL and returns what you meant. |
| Save it | Save this before NOT IN returns zero rows again. |

```
Comment LINEAGE and we'll DM you the link. NOT IN returned zero rows. One NULL did it.

NOT IN with a subquery returns nothing as soon as the subquery holds one NULL. SQL uses three-valued logic: x <> NULL is unknown, and WHERE only keeps rows that are true.

NOT EXISTS doesn't have the trap. Same rule in SQL Server and PostgreSQL. The full walkthrough is in our guide.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q02 · Thu 2027-01-07 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| Triggers: now on the map | Lineage 0.3.0 maps your hidden trigger writes. |
| A hidden write | A trigger changes data without appearing in any stored procedure. |
| table → fires → trigger | Lineage 0.3.0 adds triggers as nodes, with a fires edge from their table. |
| SQL Server + PostgreSQL | SQL Server and PostgreSQL. Disabled triggers stay on the map, marked disabled. |
| Comment LINEAGE | Comment LINEAGE and see every trigger on the map. |

```
Comment LINEAGE and we'll DM you the link. Lineage 0.3.0 maps your hidden trigger writes.

Until now the map showed what procedures read and write. Triggers write too, and nobody sees them until an audit table fills up.

Lineage 0.3.0 scans SQL Server and PostgreSQL table and view triggers. Each one is a node with its timing and events, a fires edge from its table, and column lineage from inserted and deleted (or NEW and OLD). Disabled triggers stay in the graph with enabled: false.

DDL, logon and server triggers aren't covered yet.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q03 · Sat 2027-01-09 09:30 IST · embed

| Card | Voiceover |
|---|---|
| tenant_id from the browser | Tenant 42 becomes 43 in your URL. No hack needed. |
| ?tenant=42 → 43 | Change one number in the request, and you're reading someone else's rows. |
| Token signed by your server | In Embed, your server signs a short-lived token for each customer. |
| Filter added on our server | The tenant filter comes only from that token, and we add it to every query. |
| Comment EMBED | Comment EMBED. Never trust the browser with a tenant id. |

```
Comment EMBED and we'll DM you the free workspace link. Tenant 42 becomes 43 in your URL. No hack needed.

The most common multi-tenant dashboard leak: the tenant id travels from the browser, and the server believes it.

Embed by Noesis never takes it from the client. Your backend mints a short-lived signed token, and the tenant filter is injected server-side on every query. Every embeddable dataset must name its tenant column, or it can't be embedded.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q04 · Sun 2027-01-10 19:30 IST · sql

| Card | Voiceover |
|---|---|
| sp_rename ≠ safe | sp_rename renamed the column. Your views didn't hear. |
| It even warns you | SQL Server prints a warning: this could break scripts and stored procedures. |
| Views, procs, reports | Anything that names the old column fails the next time it runs. |
| Check dependants first | So find every dependant first. lineage impact with -c lists them, column by column. |
| Comment LINEAGE | Comment LINEAGE before your next sp_rename. |

```
Comment LINEAGE and we'll DM you the link. sp_rename renamed the column. Your views didn't hear.

sp_rename changes the column name and nothing else. Views, stored procedures, functions and reports that use the old name break the next time they run, and SQL Server only gives you a warning.

List the dependants before you rename. noesis-lineage impact -c ColumnName walks views, procedures, variables and parameters downstream. Full steps in our rename guide.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q05 · Tue 2027-01-12 09:30 IST · sql

| Card | Voiceover |
|---|---|
| 4x rows, wrong SUM | Your JOIN returned 4x the rows. Your SUM believed it. |
| Many-to-many keys | Join orders to payments and shipments together, and every pair becomes a row. |
| Totals multiply | Each order total is now counted once per payment and shipment. |
| Aggregate first | Sum each side in its own subquery, then join on the key. |
| Check the count | Compare COUNT before and after the JOIN. Save this. |

```
Comment LINEAGE and we'll DM you the link. Your JOIN returned 4x the rows. Your SUM believed it.

Join fan-out: two one-to-many joins on the same key multiply rows, and SUM() counts the same amount again and again.

Aggregate each child table first, then join the results. And compare COUNT(*) before and after any join you don't trust. Illustrative 4x: the real factor is payments times shipments.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q06 · Thu 2027-01-14 19:30 IST · gitql

| Card | Voiceover |
|---|---|
| 400 lines, 3 changes | Your diff shows 400 changed lines. Three of them matter. |
| Formatting noise | Someone re-scripted the schema, and every whitespace change shows up. |
| Objects, not text | GitQL compares tables, columns, indexes, views and procedures as objects. |
| gitql diff | So gitql diff shows the three real changes, and formatting doesn't. |
| Comment GITQL | Comment GITQL. Review three lines, not 400. |

```
Comment GITQL and we'll DM you the beta link. Your diff shows 400 changed lines. Three of them matter.

Text diffs of SQL scripts drown real changes in formatting. GitQL diffs the schema itself: tables, columns, indexes, views and procedures as objects.

PostgreSQL, MySQL, SQL Server and Oracle, same commands on each. The 400 and 3 are illustrative.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q07 · Sat 2027-01-16 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Indexed. Still scans. | Both columns are indexed. The JOIN still scans. |
| varchar = nvarchar | One side is varchar, the other nvarchar. SQL Server converts one to match. |
| CONVERT_IMPLICIT | The plan shows CONVERT_IMPLICIT, and the seek on that index is gone. |
| Match the types | Make both columns the same type and the seek comes back. |
| Read the plan | Indexed isn't enough if the JOIN still scans. Save this. |

```
Comment LINEAGE and we'll DM you the link. Both columns are indexed. The JOIN still scans.

A join between varchar and nvarchar makes SQL Server convert one side, often the indexed column, so it can't seek. Look for CONVERT_IMPLICIT in the execution plan.

Fix the column types, or cast the parameter side, so the indexed column stays untouched. MySQL has the same trap with mismatched collations.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q08 · Sun 2027-01-17 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| exit 1 | Exit code 1: you just deleted something still in use. |
| lineage diff in CI | noesis-lineage diff compares two scans, before and after your change. |
| removed_with_dependents | If an object is gone and something still depends on it, that's a finding. |
| --fail-on fails the build | With --fail-on removed-dependents, the pipeline stops before production does. |
| Comment LINEAGE | Comment LINEAGE, and let exit code 1 catch it. |

```
Comment LINEAGE and we'll DM you the link. Exit code 1: you just deleted something still in use.

noesis-lineage diff compares two lineage.json files. It reports removed objects that something still depends on, new parse failures and new unresolved references.

Add --fail-on removed-dependents and it exits 1, so CI fails. There's a GitHub Actions example in the repo. It reads files only: no network, no database connection.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q09 · Tue 2027-01-19 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Hanging, CPU idle | Query hangs at 0% CPU? It's not working, it's waiting. |
| blocking_session_id | In SQL Server, sys.dm_exec_requests shows who is blocking whom. |
| Follow the chain | Follow blocking_session_id until you reach a session that isn't blocked. |
| pg_blocking_pids() | In PostgreSQL, pg_blocking_pids gives the same chain. |
| Find the head blocker | Fix the head blocker, and the query stops waiting. Save this. |

```
Comment LINEAGE and we'll DM you the link. Query hangs at 0% CPU? It's not working, it's waiting.

A query that hangs with idle CPU is usually waiting, not working. Find the head blocker: the session at the top of the chain that nobody is blocking.

SQL Server: sys.dm_exec_requests.blocking_session_id. PostgreSQL: pg_blocking_pids(pid) with pg_stat_activity. Then fix what it holds open, usually a long transaction.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q10 · Thu 2027-01-21 19:30 IST · embed

| Card | Voiceover |
|---|---|
| 12,34,567 | 12,34,567. Your dashboard says 1,234,567. |
| Lakh and crore | Indian users read lakhs and crores. Western grouping makes them do maths. |
| Intl en-IN | In JavaScript, Intl.NumberFormat with en-IN gives the Indian grouping. |
| Built into Embed | Embed has lakh and crore formatting built in, next to international notation. |
| Comment EMBED | Comment EMBED and show 12,34,567 the right way. |

```
Comment EMBED and we'll DM you the free workspace link. 12,34,567. Your dashboard says 1,234,567.

Indian digit grouping puts commas after the first three digits, then every two: 12,34,567. Intl.NumberFormat('en-IN') does it in one line.

Embed by Noesis ships lakh and crore formatting alongside standard notation, so your Indian customers read numbers the way they write them.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q11 · Sat 2027-01-23 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Slow today. No change. | Same query, 10x slower today, and you didn't change it. |
| Stale statistics | The optimizer guessed row counts from statistics taken before a big load. |
| Bad estimate, bad plan | A bad estimate picks a bad plan: wrong join, wrong memory grant. |
| UPDATE STATISTICS | Check the last update date, then run UPDATE STATISTICS on that table. |
| Not always the fix | If the plan doesn't change, it wasn't stats. Save this. |

```
Comment LINEAGE and we'll DM you the link. Same query, 10x slower today, and you didn't change it.

When a query slows down overnight with no deployment, check statistics first. STATS_DATE() shows when each one was last updated.

UPDATE STATISTICS fixes stale estimates. It won't fix a missing index or parameter sniffing, so compare the plan before and after. The 10x is illustrative.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q12 · Sun 2027-01-24 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| No database needed | No database connection? You still get lineage, in 6 dialects. |
| scan-files ./db | noesis-lineage scan-files reads a folder of .sql files from your repo. |
| Six dialects | T-SQL, PostgreSQL, MySQL, Oracle, Snowflake or ANSI. |
| Same map, from Git | You get the same lineage.json and map, straight from source control. |
| Comment LINEAGE | Comment LINEAGE. No connection string needed. |

```
Comment LINEAGE and we'll DM you the link. No database connection? You still get lineage, in 6 dialects.

No credentials? No problem. noesis-lineage scan-files builds lineage.json from the .sql files in a folder, with --dialect tsql, postgres, mysql, oracle, snowflake or ansi.

Good for code review, for repos you can't connect to, and for CI. It also reads dbt projects with scan-dbt.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q13 · Tue 2027-01-26 09:30 IST · sql

| Card | Voiceover |
|---|---|
| 'hello' → 'h' | A varchar with no length stores 1 character. Yours too. |
| No length = 1 | In a DECLARE, varchar with no length means varchar(1). |
| CAST is 30 | In CAST, no length means 30. Different rule, same silence. |
| No error | SQL Server truncates quietly. No warning. |
| Always give a length | Always write the length. Save this. |

```
Comment LINEAGE and we'll DM you the link. A varchar with no length stores 1 character. Yours too.

varchar with no length is varchar(1) in DECLARE and in column definitions, and varchar(30) in CAST and CONVERT. Either way, SQL Server truncates without an error.

Always write the length.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q14 · Thu 2027-01-28 19:30 IST · gitql

| Card | Voiceover |
|---|---|
| Prod ≠ main | Prod schema changed at 2am. Nobody reviewed it. Did you? |
| Schema drift | A hotfix in SSMS, an index added at 2am. Production no longer matches review. |
| gitql drift | gitql drift compares the live database with the committed schema. |
| Fail the pipeline | When they differ, it can fail the pipeline before the next deploy breaks. |
| Comment GITQL | Comment GITQL, so nobody's 2am change goes unreviewed. |

```
Comment GITQL and we'll DM you the beta link. Prod schema changed at 2am. Nobody reviewed it. Did you?

Schema drift is when production no longer matches what you reviewed: a hand edit, a hotfix, an index someone forgot to script.

gitql drift compares a live database with the committed schema and can fail the build when they differ. Works on PostgreSQL, MySQL, SQL Server and Oracle.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q15 · Sat 2027-01-30 09:30 IST · sql

| Card | Voiceover |
|---|---|
| 1/2 = 0 | SELECT 1/2 returns 0. Your percentages are wrong. |
| Integer division | Two integers divide as integers in SQL Server and PostgreSQL. |
| 0.5 → 0 | The fraction is thrown away, so every ratio under 1 becomes 0. |
| 1.0 * a / b | Cast one side to decimal, or multiply by 1.0 first. |
| Save it | Your percentages are wrong until you cast. Save this. |

```
Comment LINEAGE and we'll DM you the link. SELECT 1/2 returns 0. Your percentages are wrong.

SELECT 1/2 is 0 in SQL Server and PostgreSQL, because integer divided by integer stays integer. Conversion rates and percentages quietly become zero.

Cast one operand to decimal (or numeric) before dividing.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q16 · Sun 2027-01-31 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| Nothing uses these | Find tables nobody uses in your SQL Server. One command. |
| noesis-lineage unused | unused lists objects nothing else in the database references. |
| Broken refs too | Plus broken references: names used but defined nowhere. |
| Then check usage stats | It's dependency evidence. Confirm with usage stats before you drop anything. |
| Comment LINEAGE | Comment LINEAGE and find what nothing uses. |

```
Comment LINEAGE and we'll DM you the link. Find tables nobody uses in your SQL Server. One command.

noesis-lineage unused reads your lineage.json and lists objects nothing in the database references, plus broken references. A table with triggers is reported with low confidence, because writing to it runs code.

It can't see application code, so treat it as a shortlist. Confirm with usage stats and retire reversibly.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q17 · Tue 2027-02-02 09:30 IST · sql

| Card | Voiceover |
|---|---|
| 'abc' + NULL = NULL | 'Ann' + NULL is NULL, not 'Ann'. Check your names. |
| One NULL kills it | No middle name, and the whole concatenated string becomes NULL. |
| CONCAT() skips NULL | CONCAT treats NULL as an empty string, in SQL Server and PostgreSQL. |
| // has the same trap | PostgreSQL's double pipe returns NULL too. |
| Use CONCAT | Use CONCAT for names and addresses. Save this. |

```
Comment LINEAGE and we'll DM you the link. 'Ann' + NULL is NULL, not 'Ann'. Check your names.

With + in SQL Server or || in PostgreSQL, one NULL makes the whole string NULL. Customers without a middle name get a blank full name.

CONCAT() and CONCAT_WS() treat NULL as empty. Use them for anything built from optional parts.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q18 · Thu 2027-02-04 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| 1 column, 7 objects | Rename one column. 7 objects break. Know which first. |
| impact -c | noesis-lineage impact with -c follows a single column downstream. |
| Through everything | Through views, procedures, variables and parameters. |
| Or upstream | Use -d up to see where a number in a report comes from. |
| Comment LINEAGE | Comment LINEAGE and know which 7. |

```
Comment LINEAGE and we'll DM you the link. Rename one column. 7 objects break. Know which first.

Column-level lineage answers the question table-level maps can't: if this column changes, which objects use it?

noesis-lineage impact -c follows column edges downstream, or upstream with -d up, with --max-depth to bound it. The 7 is illustrative: run it on your own database.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q19 · Sat 2027-02-06 09:30 IST · embed

| Card | Voiceover |
|---|---|
| Cache key ≠ tenant | 2 customers, 1 cache key: you served the wrong chart. |
| Same query text | Two customers run the same dashboard. Same SQL, same cache key. |
| Wrong rows served | The second one gets the first one's cached result. |
| Tenant in the key | The tenant has to be part of the query and the cache key, set on the server. |
| Comment EMBED | Comment EMBED. Cache the chart, not the leak. |

```
Comment EMBED and we'll DM you the free workspace link. 2 customers, 1 cache key: you served the wrong chart.

A shared cache key is one of the seven multi-tenant mistakes in our guide. If the tenant isn't part of the key, two customers with the same dashboard can get each other's results.

In Embed, the tenant filter is injected server-side from a verified token, before the query and its cache entry exist.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q20 · Sun 2027-02-07 19:30 IST · sql

| Card | Voiceover |
|---|---|
| YEAR(col) = 2026 | WHERE YEAR of OrderDate equals 2026 skips your index. |
| Function on the column | Wrapping the column in a function hides it from the index. |
| Every row computed | So the database computes YEAR for every row: a scan. |
| >= and < | Write a range: on or after January 1st, before next January 1st. |
| Save it | Same result, index seek. Save this. |

```
Comment LINEAGE and we'll DM you the link. WHERE YEAR(OrderDate) = 2026 skips your index.

A function on an indexed column makes the predicate non-sargable: the index can't seek, so the database scans.

Rewrite as a range: OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'. Works in SQL Server, PostgreSQL and MySQL.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q21 · Tue 2027-02-09 09:30 IST · gitql

| Card | Voiceover |
|---|---|
| DROP COLUMN ahead | Before you drop 1 column, GitQL warns you. |
| gitql plan | gitql plan writes the migration as dependency-ordered SQL, to a file. |
| Warnings up front | Destructive steps come with a warning before anything runs. |
| apply --dry-run | Dry-run it. Nothing executes until you run gitql apply. |
| Comment GITQL | Comment GITQL. Read the warning before the drop. |

```
Comment GITQL and we'll DM you the beta link. Before you drop 1 column, GitQL warns you.

gitql plan turns your schema changes into dependency-ordered SQL in a file you can review, with warnings on destructive steps like dropped columns.

gitql apply --dry-run shows what would run. Nothing touches the database until you apply a plan you've read.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q22 · Thu 2027-02-11 19:30 IST · sql

| Card | Voiceover |
|---|---|
| 900 ≠ 1,000 | COUNT of email said 900. You have 1,000 customers. |
| COUNT(col) skips NULL | COUNT of a column counts only non-NULL values. |
| COUNT(*) counts rows | COUNT star counts rows, NULLs included. |
| Pick on purpose | Use COUNT(*) for rows, COUNT(col) for filled values. |
| Save it | Know which COUNT your report uses before you count customers. Save this. |

```
Comment LINEAGE and we'll DM you the link. COUNT(email) said 900. You have 1,000 customers.

COUNT(column) ignores NULLs, COUNT(*) doesn't. 100 customers without an email and the two numbers differ by 100 (illustrative numbers).

Both are right. Just make sure the report asks the question you meant.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q23 · Sat 2027-02-13 09:30 IST · lineage

| Card | Voiceover |
|---|---|
| Agent ≠ impact check | AI wrote your migration in 30 seconds. It never checked what breaks. |
| noesis-lineage-mcp | The Lineage MCP server gives agents impact analysis over your lineage file. |
| Now on PyPI | It's on PyPI and runs locally over stdio. |
| No share tool | It uploads nothing, has no share tool, and never sees your password in a prompt. |
| Comment LINEAGE | Comment LINEAGE before your agent writes the next migration. |

```
Comment LINEAGE and we'll DM you the link. AI wrote your migration in 30 seconds. It never checked what breaks.

Coding agents write migrations without knowing what depends on what. noesis-lineage-mcp lets them summarise lineage.json, find objects and trace column or object impact.

It's on PyPI, runs locally over stdio, makes no network requests and has no share tool. Database passwords come from the server's environment, never from tool arguments. The 30 seconds is illustrative.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q24 · Sun 2027-02-14 19:30 IST · sql

| Card | Voiceover |
|---|---|
| SELECT * froze | Add 1 column. SELECT * in your view still won't show it. |
| Bound at creation | A view's column list is fixed when it's created. |
| New column missing | Add a column to the table and the view keeps the old list. |
| sp_refreshview | Refresh it, or better, list the columns by name. |
| Save it | No SELECT star in views. Save this. |

```
Comment LINEAGE and we'll DM you the link. Add 1 column. SELECT * in your view still won't show it.

In SQL Server a non-schemabound view stores its column list when it's created. Add or reorder table columns and SELECT * in the view can return the old shape, or the wrong columns.

Name the columns. If you inherited SELECT * views, sp_refreshview updates them.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q25 · Tue 2027-02-16 09:30 IST · embed

| Card | Voiceover |
|---|---|
| Build it yourself? | Building dashboards in-house? Charts aren't what costs you. |
| Charts are the easy part | Charts take a week. Tenant isolation, caching and permissions take the rest. |
| Then every request | Then every customer wants a different report. |
| Or embed it | Embed connects read-only, builds dashboards visually, and drops in as a component. |
| Comment EMBED | Comment EMBED, before in-house dashboards cost you months. |

```
Comment EMBED and we'll DM you the free workspace link. Building dashboards in-house? Charts aren't what costs you.

Build vs buy for customer-facing analytics: the chart library is the small part. Tenant isolation, query limits, caching, theming, scheduled reports and the next customer's custom request are the months.

Embed by Noesis covers those, with a React and web component SDK and a free development workspace. Our build-vs-buy guide has the checklist.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q26 · Thu 2027-02-18 19:30 IST · sql

| Card | Voiceover |
|---|---|
| BETWEEN missed the 31st | BETWEEN missed 1 full day of your orders. The 31st. |
| Midnight only | BETWEEN January 1 and January 31 stops at midnight on the 31st. |
| datetime has time | An order at 3pm on the 31st is after that, so it's out. |
| >= start, < next day | Use on or after the 1st, and before February 1st. |
| Save it | Half-open ranges catch every order on the 31st. Save this. |

```
Comment LINEAGE and we'll DM you the link. BETWEEN missed 1 full day of your orders. The 31st.

With a datetime column, BETWEEN '2026-01-01' AND '2026-01-31' ends at 2026-01-31 00:00:00. Everything later that day is excluded.

Use a half-open range: >= '2026-01-01' AND < '2026-02-01'.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q27 · Sat 2027-02-20 09:30 IST · gitql

| Card | Voiceover |
|---|---|
| Who added this? | Who added this index? 1 command shows you, not Slack. |
| Schema history | GitQL commits the schema itself, object by object. |
| log and blame | gitql log shows the history. gitql blame shows who changed each object, and when. |
| In your Git repo | The history lives in your own Git repository. |
| Comment GITQL | Comment GITQL. Stop asking who added it. |

```
Comment GITQL and we'll DM you the beta link. Who added this index? 1 command shows you, not Slack.

When a schema change surprises you, the first question is who made it and why. gitql log and gitql blame answer it for tables, columns, indexes, views and procedures, and gitql revert undoes it.

The history is stored in your own Git repo.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q28 · Sun 2027-02-21 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| 200,000 objects | 200,000 objects. One scan. Bounded time. |
| Big estates | Legacy databases get huge: thousands of procedures, tens of thousands of tables. |
| Timeouts and caps | Every catalog query has a timeout, and the object count is capped, by default 200,000. |
| Viewer stays readable | The viewer handles very large graphs, so you can still find your way. |
| Comment LINEAGE | Comment LINEAGE and scan the big one. |

```
Comment LINEAGE and we'll DM you the link. 200,000 objects. One scan. Bounded time.

Lineage scans very large databases completely, in bounded time. --timeout is 120 seconds per catalog query and --max-objects is 200,000 by default. A lineage file holds up to 200,000 objects and 1,000,000 edges.

The viewer was rebuilt to keep very large graphs readable.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q29 · Tue 2027-02-23 09:30 IST · sql

| Card | Voiceover |
|---|---|
| NOLOCK: fast and wrong | NOLOCK counted your rows twice. Still want it fast? |
| Read uncommitted | NOLOCK reads data other transactions haven't committed. |
| Missed and doubled | During page splits it can skip rows or read them twice. |
| Snapshot isolation | If blocking is the problem, look at read committed snapshot. |
| Save it | Don't put NOLOCK on money. Save this. |

```
Comment LINEAGE and we'll DM you the link. NOLOCK counted your rows twice. Still want it fast?

NOLOCK (READ UNCOMMITTED) can return rows that get rolled back, and can skip or double-read rows while pages move. Fine for a rough count, wrong for totals.

If readers are blocked by writers, read committed snapshot isolation is the usual fix.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q30 · Thu 2027-02-25 19:30 IST · embed

| Card | Voiceover |
|---|---|
| Every Monday, 9am | Send the dashboard every Monday, without writing a cron. |
| Scheduled email | Embed sends dashboards by email on a schedule. |
| Up to 20 people | Up to 20 recipients per schedule. |
| Every delivery logged | Every delivery is logged, so you can prove it went out. |
| Comment EMBED | Comment EMBED. Monday's dashboard, sent. |

```
Comment EMBED and we'll DM you the free workspace link. Send the dashboard every Monday, without writing a cron.

Some customers won't log in. Send them the dashboard instead: Embed by Noesis schedules email reports to up to 20 recipients, with every delivery logged.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q31 · Sat 2027-02-27 09:30 IST · sql

| Card | Voiceover |
|---|---|
| ISNULL truncated it | ISNULL cut your text to two characters. |
| Type of the first arg | ISNULL returns the type of its first argument. |
| varchar(2) wins | If that's varchar 2, the fallback gets cut to 2 characters. |
| COALESCE | COALESCE uses the widest type of all its arguments. |
| Save it | Know when ISNULL cuts your text. Save this. |

```
Comment LINEAGE and we'll DM you the link. ISNULL cut your text to two characters.

In SQL Server, ISNULL(a, b) returns a's data type, so a longer fallback b is truncated to fit. COALESCE picks the highest-precedence type across all arguments.

PostgreSQL has COALESCE only.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q32 · Sun 2027-02-28 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| Lineage app | Lineage now has an app. Free tier included. |
| lineage.usenoesis.dev | Hosted scans, stored history and team features. |
| Free tier | The free tier gives you 3 hosted scans a month on one datasource. |
| CLI stays free | The CLI, viewer, MCP server and VS Code extension stay free and open source. |
| Comment LINEAGE | Comment LINEAGE for the app link. |

```
Comment LINEAGE and we'll DM you the link. Lineage now has an app. Free tier included.

The Lineage app at lineage.usenoesis.dev adds hosted scans, stored history and team features. The free tier covers 3 hosted scans a month on 1 datasource; paid plans are in INR.

The CLI, local viewer and MCP server stay Apache-2.0 and free. Local scans still upload nothing.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q33 · Tue 2027-03-02 09:30 IST · sql

| Card | Voiceover |
|---|---|
| NULL = NULL → ? | NULL = NULL isn't true. Your join just lost 2 rows. |
| Joins drop them | So a join on a nullable key silently drops rows on both sides. |
| WHERE col = NULL | And WHERE column equals NULL never matches anything. |
| IS NULL | Use IS NULL, or IS NOT DISTINCT FROM in PostgreSQL. |
| Save it | Unknown isn't true. Save this. |

```
Comment LINEAGE and we'll DM you the link. NULL = NULL isn't true. Your join just lost 2 rows.

Any comparison with NULL is unknown, including NULL = NULL. WHERE col = NULL returns nothing, and joins on nullable keys drop the NULL rows.

Use IS NULL. PostgreSQL (and SQL Server 2022) have IS NOT DISTINCT FROM for NULL-safe equality. The 2 rows are illustrative.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q34 · Thu 2027-03-04 19:30 IST · gitql

| Card | Voiceover |
|---|---|
| No Instant Client | Oracle schema diff. No Instant Client install. |
| One static binary | GitQL is a single static binary for Windows, macOS and Linux. |
| No ODBC either | No Oracle client, no ODBC runtime to install. |
| Four engines | Same commands on PostgreSQL, MySQL, SQL Server and Oracle. |
| Comment GITQL | Comment GITQL. Download, run, diff. |

```
Comment GITQL and we'll DM you the beta link. Oracle schema diff. No Instant Client install.

GitQL ships as one static binary. No Oracle Instant Client and no ODBC runtime, so it runs on a fresh laptop or CI runner.

The same init, snapshot, diff, plan and drift commands work on all four engines.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q35 · Sat 2027-03-06 09:30 IST · lineage

| Card | Voiceover |
|---|---|
| Rules in a HAVING | Who earns commission? 1 HAVING clause you never documented. |
| Rules, extracted | Lineage lists the business rules in each stored procedure. |
| Filters, joins, aggregates | WHERE filters, joins and aggregations, with the SQL they came from. |
| When docs don't exist | It's what you read when nobody wrote the rules down. |
| Comment LINEAGE | Comment LINEAGE and find the HAVING. |

```
Comment LINEAGE and we'll DM you the link. Who earns commission? 1 HAVING clause you never documented.

Business logic lives in WHERE and HAVING clauses nobody documented. Lineage extracts the rules in each stored procedure: filters, joins and aggregations, with the SQL they came from.

SQL Server and PostgreSQL. Not a replacement for docs; what you read when there aren't any.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q36 · Sun 2027-03-07 19:30 IST · sql

| Card | Voiceover |
|---|---|
| ORDER BY in a view | ORDER BY in your view? SQL Server won't keep it. |
| TOP 100 PERCENT | SQL Server only lets you write it with TOP, and then ignores the order. |
| Rows in any order | The outer query decides the order, not the view. |
| Order at the end | Put ORDER BY in the query that reads the view. |
| Save it | Sort last. SQL Server won't keep ORDER BY in a view. Save this. |

```
Comment LINEAGE and we'll DM you the link. ORDER BY in your view? SQL Server won't keep it.

SQL Server allows ORDER BY in a view only with TOP (or OFFSET), and the optimizer is free to ignore it for TOP 100 PERCENT. A view is a set; it has no order.

Sort in the final query.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q37 · Tue 2027-03-09 09:30 IST · embed

| Card | Voiceover |
|---|---|
| Describe it | Describe your dashboard in 1 sentence. Edit the draft. |
| AI draft | Type what you want. Embed drafts it from your defined datasets. |
| Then arrange | Arrange charts, filters and metrics visually. |
| Still tenant-safe | Every query still runs read-only, with the tenant filter added on our server. |
| Comment EMBED | Comment EMBED and describe your first one. |

```
Comment EMBED and we'll DM you the free workspace link. Describe your dashboard in 1 sentence. Edit the draft.

Start a customer dashboard by describing it. Embed drafts charts, filters and metrics from the datasets you've defined, and you edit the draft visually.

Queries stay read-only, with timeouts, row limits and the server-side tenant filter.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q38 · Thu 2027-03-11 19:30 IST · sql

| Card | Voiceover |
|---|---|
| sp_depends: retired | sp_depends is deprecated. Here's what replaced it. |
| sys.sql_expression_dependencies | sys.sql_expression_dependencies lists references by name. |
| Misses dynamic SQL | It can't see dynamic SQL, and some cross-database names stay unresolved. |
| Parse the code | For reads versus writes, you have to parse the module. |
| Save it | Know what your dependency view can't see. Save this. |

```
Comment LINEAGE and we'll DM you the link. sp_depends is deprecated. Here's what replaced it.

sp_depends is deprecated. sys.sql_expression_dependencies and sys.dm_sql_referencing_entities replace it, but they record references, not whether a procedure reads or writes, and they can't see dynamic SQL.

Lineage parses each module for reads, writes and calls, and falls back to these references when a module can't be parsed.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q39 · Sat 2027-03-13 09:30 IST · lineage

| Card | Voiceover |
|---|---|
| 3 databases, 1 map | 3 databases, 1 map. No more guessing cross-database calls. |
| Cross-database calls | Sales calls CRM, CRM reads a linked server. Separate scans can't show it. |
| noesis-lineage merge | merge combines several lineage files, each with its own alias. |
| One graph | So cross-database reads and writes join up in one map. |
| Comment LINEAGE | Comment LINEAGE and map all three. |

```
Comment LINEAGE and we'll DM you the link. 3 databases, 1 map. No more guessing cross-database calls.

Estates span databases. noesis-lineage merge combines several lineage.json files, each given an alias, so ids become [alias].[schema].[name] and cross-database references connect.

It reads files only. No network, no database connection.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q40 · Sun 2027-03-14 19:30 IST · gitql

| Card | Voiceover |
|---|---|
| git branch, for schemas | Branch your schema like code. 0 hand-written migration scripts. |
| gitql branch | Make a branch for a feature's schema changes. |
| diff and merge | Diff it against main, then merge it back. |
| Then plan | GitQL writes the migration plan from the merged result. |
| Comment GITQL | Comment GITQL and branch your schema. |

```
Comment GITQL and we'll DM you the beta link. Branch your schema like code. 0 hand-written migration scripts.

init, snapshot, commit, branch, merge, log, blame, revert: the Git workflow you know, applied to schema objects. Then gitql plan writes the migration from the result.

In beta and free on PostgreSQL, MySQL, SQL Server and Oracle.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q41 · Tue 2027-03-16 09:30 IST · sql

| Card | Voiceover |
|---|---|
| DISTINCT: a bandage | DISTINCT hid your duplicates. Your SUM is still 2x wrong. |
| Why duplicates? | Duplicates usually mean a join matched more rows than you expected. |
| Totals still wrong | DISTINCT hides them in the list, but SUM still counts them. |
| Fix the join | Find the join that fans out and fix its key. |
| Save it | Ask why before DISTINCT. Save this. |

```
Comment LINEAGE and we'll DM you the link. DISTINCT hid your duplicates. Your SUM is still 2x wrong.

A DISTINCT added to make duplicates go away usually hides a join fan-out. The listing looks right, but aggregates computed over the same join stay wrong.

Find the join that multiplies rows and fix the key. It's on our SQL code review checklist.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q42 · Thu 2027-03-18 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| No server names | Server names in your lineage file? Not unless you ask. |
| SHA-256 by default | Server and database names are hashed unless you pass include-names. |
| No module SQL | Full module SQL stays out unless you pass include-sql. |
| No table data | And table data never goes in. The scan reads catalog views only. |
| Comment LINEAGE | Comment LINEAGE. Safe to share, by default. |

```
Comment LINEAGE and we'll DM you the link. Server names in your lineage file? Not unless you ask.

A default lineage.json carries objects, columns, edges and extracted rules. Server and database names are SHA-256 hashes unless you pass --include-names, and full module SQL is left out unless you pass --include-sql.

Rules are real snippets of your SQL, so literals in filters come along. Read the file before you share it.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q43 · Sat 2027-03-20 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Who writes this? | Your procs don't write this table. It still changes. |
| A trigger | A trigger on another table writes to it. |
| sys.triggers | List every trigger with sys.triggers, and its body with OBJECT_DEFINITION. |
| pg_trigger | In PostgreSQL, pg_trigger, and the function it calls. |
| Save it | Check triggers when a table still changes. Save this. |

```
Comment LINEAGE and we'll DM you the link. Your procs don't write this table. It still changes.

Triggers change data without appearing in any procedure. In SQL Server, sys.triggers plus OBJECT_DEFINITION lists them all; in PostgreSQL, pg_trigger and the trigger function.

Lineage 0.3.0 puts them on the map, with a fires edge from each table. Our guide has the catalog queries.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q44 · Sun 2027-03-21 19:30 IST · embed

| Card | Voiceover |
|---|---|
| Claude writes the route | Claude writes your embed token route. You review 1 file. |
| Skill + MCP server | Embed has a Claude skill and an MCP server. |
| Route and component | It writes the token route and the client component in your app. |
| Go-live checklist | Mints short-lived test tokens, then runs the go-live checklist. |
| Comment EMBED | Comment EMBED and let Claude write it. |

```
Comment EMBED and we'll DM you the free workspace link. Claude writes your embed token route. You review 1 file.

The Embed Claude skill and MCP server let coding agents wire Embed into your app: the server route that signs tokens, the client component, short-lived test tokens and the go-live checklist.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q45 · Tue 2027-03-23 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Dynamic SQL: blind spot | Dynamic SQL is 1 blind spot no static tool sees. Not even ours. |
| EXEC(@sql) | EXEC and sp_executesql run a string. Static tools can't see what's in it. |
| Marked partial | Lineage marks it partial with a dynamic_sql issue, not silently complete. |
| Literals are parsed | A literal string is parsed. A built one gets flagged for review. |
| Save it | Know where your blind spots are. Save this. |

```
Comment LINEAGE and we'll DM you the link. Dynamic SQL is 1 blind spot no static tool sees. Not even ours.

EXEC and sp_executesql run SQL that only exists at run time, so every static dependency tool goes blind there.

Lineage parses literal strings and marks modules that build SQL as partial with a dynamic_sql issue and the line number, so you review the gap instead of trusting it.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q46 · Thu 2027-03-25 19:30 IST · gitql

| Card | Voiceover |
|---|---|
| Nothing runs | Nothing runs until you type apply. |
| snapshot, diff, plan | Snapshot, diff and plan only read your database. |
| Plan is a file | The plan is SQL in a file. Review it like any pull request. |
| gitql apply | Only gitql apply executes, and only the plan you reviewed. |
| Comment GITQL | Comment GITQL. Nothing runs until apply. |

```
Comment GITQL and we'll DM you the beta link. Nothing runs until you type apply.

GitQL separates looking from changing. snapshot, diff, plan and drift read; gitql apply is the only command that executes, and it runs the plan file you reviewed. --dry-run shows it first.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q47 · Sat 2027-03-27 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Unused since Tuesday | Never trust 'unused' stats after a restart. Yours reset Tuesday. |
| Stats reset | sys.dm_db_index_usage_stats resets when the service restarts. |
| Month-end job | The monthly report that needs it hasn't run yet. |
| Check uptime | Check sqlserver_start_time before you trust 'unused'. |
| Save it | Retire slowly. Unused stats reset on every restart. Save this. |

```
Comment LINEAGE and we'll DM you the link. Never trust 'unused' stats after a restart. Yours reset Tuesday.

Index and table usage stats in SQL Server are cleared on restart. Unused since the last reboot isn't unused.

Check sys.dm_os_sys_info.sqlserver_start_time, wait past month-end and quarter-end, and retire reversibly: rename or revoke before you drop.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q48 · Sun 2027-03-28 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| Wifi off. Still works. | Open your lineage map with 0 network access. Still works. |
| One HTML file | render writes one self-contained HTML file. |
| connect-src 'none' | Its Content-Security-Policy blocks every network request. |
| Attach it anywhere | Attach it to a ticket. Nothing to host, nothing to install. |
| Comment LINEAGE | Comment LINEAGE and turn your wifi off. |

```
Comment LINEAGE and we'll DM you the link. Open your lineage map with 0 network access. Still works.

noesis-lineage render writes the whole map into one HTML file with connect-src 'none', so it can't make network requests. Open it on a plane, attach it to a ticket, hand it to an auditor.

The hosted viewer at lineage.usenoesis.dev also opens files in your browser without uploading them.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q49 · Tue 2027-03-30 09:30 IST · sql

| Card | Voiceover |
|---|---|
| OR in the JOIN | OR in your JOIN turned 1 seek into a scan. |
| Two keys, one join | ON a.id = b.id OR a.code = b.code can't use one index cleanly. |
| Scan or spool | The optimizer often falls back to scans or loops. |
| UNION ALL | Split it into two joins with UNION ALL, and remove overlaps. |
| Save it | Watch for OR in joins, and get the seek back. Save this. |

```
Comment LINEAGE and we'll DM you the link. OR in your JOIN turned 1 seek into a scan.

An OR between two join conditions usually stops index seeks. Rewrite as two queries, one per condition, combined with UNION ALL (excluding rows that match both), and compare the plans.

One of six red flags in our SQL code review checklist.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q50 · Thu 2027-04-01 19:30 IST · embed

| Card | Voiceover |
|---|---|
| One required column | Every embeddable dataset needs 1 column. No exceptions. |
| tenant_column | In Embed, a dataset without a tenant column can't be embedded. |
| Filter on it | That's the column the server-side filter uses on every query. |
| No opt-out | There's no setting to skip it. |
| Comment EMBED | Comment EMBED. One column, every dataset. |

```
Comment EMBED and we'll DM you the free workspace link. Every embeddable dataset needs 1 column. No exceptions.

Embed refuses to embed a dataset that doesn't name its tenant column. That column is where the server-side filter from the signed token is applied, on every query.

No tenant column, no embedding. That's the point.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q51 · Sat 2027-04-03 09:30 IST · sql

| Card | Voiceover |
|---|---|
| Inherited it? | Inherited a database nobody documented? Start here. |
| What reads, writes, calls | First, map what each procedure reads, writes and calls. |
| Then triggers and jobs | Then triggers. Then what runs on a schedule. |
| Then usage | Then what's actually used, from usage stats. |
| Save it | Map the database before you change anything. Save this. |

```
Comment LINEAGE and we'll DM you the link. Inherited a database nobody documented? Start here.

Our guide to mapping a legacy SQL Server or PostgreSQL database: scan the catalog locally, explore reads, writes and calls, check triggers and scheduled jobs, then trace impact before your first change.

Lineage now covers the triggers step. SQL Agent jobs are still a manual check.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q52 · Sun 2027-04-04 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| ok · partial · failed | 2 statuses you should never ignore: partial and failed. |
| ok | OK: every statement parsed. Reads, writes and calls are on the map. |
| partial | Partial: something didn't, like dynamic SQL. The static parts stay. |
| failed | Failed: nothing parsed, like WITH ENCRYPTION. It says so. |
| Comment LINEAGE | Comment LINEAGE, and never ignore partial or failed. |

```
Comment LINEAGE and we'll DM you the link. 2 statuses you should never ignore: partial and failed.

Every view, procedure, function and trigger in a Lineage scan carries a parseStatus of ok, partial or failed, with parseIssues saying why. Failed modules fall back to catalog references so they aren't silently empty.

Read the issues before you trust the map.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q53 · Tue 2027-04-06 09:30 IST · gitql

| Card | Voiceover |
|---|---|
| Your repo, your history | Never send us your schema history. It stays in your Git repo. |
| Plain Git | GitQL stores schema snapshots and commits in your own Git repository. |
| Review in PRs | So schema changes go through the same pull requests as code. |
| No server needed | There's no hosted service in the loop. |
| Comment GITQL | Comment GITQL. Keep it in your repo. |

```
Comment GITQL and we'll DM you the beta link. Never send us your schema history. It stays in your Git repo.

GitQL keeps schema history in your own Git repo, so schema changes are reviewed in the same pull requests as the code that needs them. Nothing is sent to us.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q54 · Thu 2027-04-08 19:30 IST · sql

| Card | Voiceover |
|---|---|
| WITH ENCRYPTION | This procedure is WITH ENCRYPTION. Nobody can read it. |
| Definition hidden | OBJECT_DEFINITION returns NULL. The source isn't in the catalog. |
| Find the source | The real fix is finding the original script in source control. |
| Lineage says failed | Lineage marks it failed and keeps its catalog references. |
| Save it | Find every encrypted procedure before you migrate. Save this. |

```
Comment LINEAGE and we'll DM you the link. This procedure is WITH ENCRYPTION. Nobody can read it.

Modules created WITH ENCRYPTION hide their definition: OBJECT_DEFINITION returns NULL, so no tool can parse them. List them early in any migration: sys.sql_modules where definition IS NULL.

Lineage reports them as failed and falls back to catalog references.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q55 · Sat 2027-04-10 09:30 IST · lineage

| Card | Voiceover |
|---|---|
| Where's it from? | Stop guessing where report numbers come from. Trace 1 column up. |
| impact -d up | impact with -d up follows a column upstream. |
| Through every hop | Through views and procedures, back to the tables it starts in. |
| transform, aggregate | Each hop says direct, transform or aggregate. |
| Comment LINEAGE | Comment LINEAGE and trace it up. |

```
Comment LINEAGE and we'll DM you the link. Stop guessing where report numbers come from. Trace 1 column up.

Column edges carry a kind: direct, transform or aggregate, plus the expression when there is one. noesis-lineage impact -c Total -d up follows a report column back to its source tables.

Use --max-depth to keep it short.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q56 · Sun 2027-04-11 19:30 IST · embed

| Card | Voiceover |
|---|---|
| 6 databases, read-only | 6 databases, read-only by default. Writes never persist. |
| Connectors | PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake and ClickHouse. |
| Timeouts and row caps | Every query has a timeout and a row cap. |
| Writes never persist | Even a write-capable login runs in a transaction that can't persist. |
| Comment EMBED | Comment EMBED and connect read-only. |

```
Comment EMBED and we'll DM you the free workspace link. 6 databases, read-only by default. Writes never persist.

Embed connects to PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake and ClickHouse with a read-only login by default. Every query has a timeout and a row cap, results are cached, and workspace actions are audit-logged.

If an admin explicitly accepts a write-capable login, queries still run in a transaction that can't persist.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q57 · Tue 2027-04-13 09:30 IST · sql

| Card | Voiceover |
|---|---|
| 6 red flags | Six SQL red flags you can spot in seconds. |
| SELECT * · NOLOCK | SELECT star in views. NOLOCK everywhere. |
| YEAR(col) · DISTINCT | Functions on indexed columns. DISTINCT hiding duplicates. |
| OR joins · ORDER BY | OR in joins. ORDER BY in views. |
| Save it | Six red flags, seconds each. Save this. |

```
Comment LINEAGE and we'll DM you the link. Six SQL red flags you can spot in seconds.

Our SQL code review checklist: SELECT * in views, NOLOCK everywhere, functions on indexed columns, DISTINCT hiding duplicates, OR in joins and ORDER BY in views.

Each one is a reel on this account. Save this one for your next review.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q58 · Thu 2027-04-15 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| dbt → lineage | Got a dbt project? You get lineage for it too, free. |
| scan-dbt | scan-dbt builds lineage.json from a dbt project. |
| Same viewer | Same map, same impact command, same diff in CI. |
| Next to procs | Merge it with a database scan to see models next to procedures. |
| Comment LINEAGE | Comment LINEAGE and point it at dbt. |

```
Comment LINEAGE and we'll DM you the link. Got a dbt project? You get lineage for it too, free.

noesis-lineage scan-dbt reads a dbt project and writes the same lineage.json, so impact, diff, unused and the viewer work on it. Merge it with a database scan to see dbt models and stored procedures in one graph.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q59 · Sat 2027-04-17 09:30 IST · gitql

| Card | Voiceover |
|---|---|
| 4 engines, 1 workflow | Same commands on 4 databases. Learn 1 tool, not 4. |
| PG · MySQL · MSSQL · Oracle | PostgreSQL, MySQL, SQL Server and Oracle. |
| init → apply | init, snapshot, diff, plan, apply, drift. Everywhere. |
| One tool to learn | Teams with mixed estates learn one tool, not four. |
| Comment GITQL | Comment GITQL. Four databases, one workflow. |

```
Comment GITQL and we'll DM you the beta link. Same commands on 4 databases. Learn 1 tool, not 4.

Mixed estates usually mean a different migration tool per engine. GitQL runs the same workflow on PostgreSQL, MySQL, SQL Server and Oracle, from one binary. Free during the beta.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q60 · Sun 2027-04-18 19:30 IST · sql

| Card | Voiceover |
|---|---|
| 1 function, 50 tables | Edit 1 PostgreSQL trigger function. You just changed 50 tables. |
| NEW and OLD | Inside the function, NEW and OLD mean whichever table fired it. |
| One change, all tables | Edit the function, and you change behaviour on every one of them. |
| Check the bindings | List them from pg_trigger before you touch it. |
| Save it | One function, many tables. Save this. |

```
Comment LINEAGE and we'll DM you the link. Edit 1 PostgreSQL trigger function. You just changed 50 tables.

In PostgreSQL one trigger function can be bound to many tables, and NEW and OLD refer to whichever fired it. Changing the function changes all of them.

List bindings with pg_trigger joined to pg_proc. Lineage maps each binding as its own trigger node that calls the function. The 50 is illustrative.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q61 · Tue 2027-04-20 09:30 IST · embed

| Card | Voiceover |
|---|---|
| A logo isn't enough | A logo isn't white-label. 3 things your customers actually notice. |
| Your theme | White-label means your colours, fonts and spacing, everywhere. |
| CSS custom properties | The noesis-embed SDK themes with CSS custom properties. |
| Paid plans | White-label delivery comes with paid plans. |
| Comment EMBED | Comment EMBED. More than a logo. |

```
Comment EMBED and we'll DM you the free workspace link. A logo isn't white-label. 3 things your customers actually notice.

White-label analytics needs more than a logo swap: theming that matches your product, tenant isolation you can explain to a customer's security team, and a way out.

The noesis-embed SDK (React and web component, Apache-2.0) themes with CSS custom properties. White-label delivery is on paid plans. Checklist in our white-label guide.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```

### q62 · Thu 2027-04-22 19:30 IST · lineage

| Card | Voiceover |
|---|---|
| 4 tools compared | We compared 4 open-source lineage tools. Including ours. |
| What each reads | Some read SQL files, some read the live catalog. |
| When to pick which | The guide says when another tool fits better. |
| Honest gaps | Ours included, with its gaps. |
| Comment LINEAGE | Comment LINEAGE for the comparison. |

```
Comment LINEAGE and we'll DM you the link. We compared 4 open-source lineage tools. Including ours.

Our comparison of open-source SQL lineage tools for SQL Server: Lineage by Noesis, SQLLineage, InfoTracker and sql-server-lineage. What each reads and when to pick it, including when ours isn't the right one.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q63 · Sat 2027-04-24 09:30 IST · sql

| Card | Voiceover |
|---|---|
| 1 open transaction | 1 open transaction blocked your whole app. |
| BEGIN, then lunch | Someone ran BEGIN TRAN in a query window and walked away. |
| Locks held | Every lock it took stays until COMMIT or ROLLBACK. |
| Find it | DBCC OPENTRAN, or idle in transaction in pg_stat_activity. |
| Save it | Commit, then lunch, or your transaction blocks the app. Save this. |

```
Comment LINEAGE and we'll DM you the link. 1 open transaction blocked your whole app.

An open transaction holds its locks until it ends. A forgotten BEGIN TRAN in a query window can block an entire app.

SQL Server: DBCC OPENTRAN and sys.dm_tran_active_transactions. PostgreSQL: state = 'idle in transaction' in pg_stat_activity, and idle_in_transaction_session_timeout to cap it.

From the free guides at usenoesis.dev.

#sqlserver #postgresql #sqltips
```

### q64 · Sun 2027-04-25 19:30 IST · gitql

| Card | Voiceover |
|---|---|
| gitql revert | Undo 1 schema change without writing the rollback yourself. |
| Find the commit | gitql log shows the change that caused it. |
| revert | gitql revert creates the inverse change as a new commit. |
| Plan, then apply | Then plan and apply it like any other change. |
| Comment GITQL | Comment GITQL. Undo, reviewed. |

```
Comment GITQL and we'll DM you the beta link. Undo 1 schema change without writing the rollback yourself.

gitql revert creates the inverse of a schema commit, and it goes through the same plan and review as any other change, with destructive-step warnings. Nothing runs until gitql apply.

GitQL by Noesis. Free during the beta.

#database #devops #schemamigration
```

### q65 · Tue 2027-04-27 09:30 IST · lineage

| Card | Voiceover |
|---|---|
| Uploads nothing | It uploads nothing. Don't trust us, check the 1 command that can. |
| Open source | The code is Apache-2.0 on GitHub. Read the scan path. |
| share asks first | share is the only upload command, and it asks first, default No. |
| No telemetry | No telemetry, no update checks. |
| Comment LINEAGE | Comment LINEAGE and check it yourself. |

```
Comment LINEAGE and we'll DM you the link. It uploads nothing. Don't trust us, check the 1 command that can.

Local-first claims should be checkable. The Lineage CLI is open source: scan only opens a connection to your database, render writes an HTML file that can't make requests, and share, the only upload command, shows what it will send and defaults to No.

No telemetry. Our privacy guide walks through how to verify it.

Lineage by Noesis. Open source, Apache-2.0.

#sqlserver #datalineage #dba
```

### q66 · Thu 2027-04-29 19:30 IST · embed

| Card | Voiceover |
|---|---|
| Start free | Customer dashboards inside your SaaS. Start free. |
| Connect read-only | Connect your database with a read-only login. |
| Build visually | Build the dashboard visually, or describe it. |
| Drop in the component | Drop in the React or web component. Your server signs the token. |
| Comment EMBED | Comment EMBED and start free. |

```
Comment EMBED and we'll DM you the free workspace link. Customer dashboards inside your SaaS. Start free.

Embed by Noesis in four steps: connect read-only, define datasets with a tenant column, build the dashboard, drop in noesis-embed with a token your server signs.

A free development workspace to start, then monthly INR plans paid via UPI.

Embed by Noesis.

#saas #embeddedanalytics #dashboards
```
