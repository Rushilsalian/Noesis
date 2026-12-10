# Founder on-camera reels, 11 to 14 Dec 2026

A and B are the two co-founders. One speaker per beat; cut on every line. Screen shots use a demo or dev database you own.

## 2026-12-11 09:30 · Meet the founders
- Product: studio · keyword: none · ~28s spoken · hook #24 The Reveal (81)
- Set-up: Both on camera, side by side, at your desk. Phone at eye level, 0.5 m away. Natural light from a window in front of you.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Two founders. We cut Noesis to three tools. | 2 founders. 3 tools. | Both in frame, A talks |
| 2 | B | All three work on the databases you already run. | For the databases you already run | Cut to B, tighter |
| 3 | A | Lineage maps what reads and writes every table. | Lineage · free, open source | A, then screen: the lineage map |
| 4 | A | SQL Server and Postgres. Free and open source. | SQL Server + PostgreSQL | Screen: map, click a table |
| 5 | B | Embed puts dashboards inside your SaaS. | Embed · dashboards in your SaaS | B, then screen: a dashboard |
| 6 | B | Each customer sees only their own data. | Each customer sees only theirs | Screen: two tenants side by side |
| 7 | A | GitQL is Git for your schema. Branch, diff, merge. | GitQL · Git for your schema | A, then screen: gitql diff |
| 8 | A | That one's in beta, and free while it is. | Beta · free | A to camera |
| 9 | B | One tool a day, on real screens. Follow the founders. | Follow for the demos | Both in frame |

Caption:

```
We're the two founders of Noesis, and we've cut it down to three tools for the databases your team already runs.

Lineage by Noesis maps what reads and writes every table, view and stored procedure, on SQL Server and PostgreSQL. Free and open source.

Embed by Noesis puts customer-facing dashboards inside your SaaS, with the tenant filter enforced on the server.

GitQL by Noesis is Git-style version control for your schema: branch, diff, merge, then a reviewed migration plan. It's in beta.

Follow along this week for the demos.

#database #saas #buildinpublic
```

## 2026-12-11 13:30 · 400 procs, can't drop one table
- Product: lineage · keyword: LINEAGE · ~30s spoken · hook #3 Nobody Tells You (81)
- Set-up: A on camera with the laptop visible. Screen-record the terminal and the map separately.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 400 procs, and you can't drop one table. | 400 procs. Can't drop 1 table. | A to camera, laptop behind |
| 2 | A | Because nobody knows what still reads it. | Nobody knows what reads it | Push in |
| 3 | B | So run one Lineage scan. | 1 read-only scan | Screen: uvx noesis-lineage scan ... |
| 4 | B | It reads the catalog. Never your data. | Catalog only. Never data. | B to camera |
| 5 | B | Then ask for the impact on that one table. | impact -d down | Screen: noesis-lineage impact ... -d down |
| 6 | B | Every downstream proc and view, in one list. | Every downstream object | Screen: the impact list |
| 7 | A | Or open the map and click the table. | Click the table | Screen: map, click a table |
| 8 | A | Empty list? Drop it. | Empty list? Drop it. | A to camera |
| 9 | A | Not empty? Now you know who to ask. | Not empty? Ask them. | A to camera |
| 10 | B | Comment LINEAGE, and go drop that table. | Comment LINEAGE | B to camera |

Caption:

```
Hundreds of stored procedures, and you still can't drop one table, because nobody knows what reads it.

Lineage by Noesis scans your SQL Server or PostgreSQL catalog read-only. Then noesis-lineage impact -d down lists everything downstream of that table: the procs, views and functions that read or write it.

Empty list? Drop it. Not empty? Now you know who to ask first.

Free and open source, Apache-2.0. Install with uvx noesis-lineage.

Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-11 21:30 · Who dropped that column?
- Product: gitql · keyword: GITQL · ~30s spoken · hook #21 Mid-Sentence Start (63)
- Set-up: B on camera, A off camera asking the question. Screen-record the terminal.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | A column vanished from production. Who dropped it? | 1 column gone. Who? | B to camera, serious |
| 2 | A | Your code has git blame. Why doesn't your schema? | Code has git blame | A from off camera, cut to B |
| 3 | B | In GitQL, every schema change is a commit. | Schema changes = commits | Screen: gitql commit -m |
| 4 | B | Each one has an author and a message. | Author + message | Screen: commit detail |
| 5 | B | gitql log and gitql blame show who changed what. | gitql log · gitql blame | Screen: gitql log |
| 6 | A | And when someone edits production by hand? | Edited by hand? | A, off camera |
| 7 | B | gitql drift compares live with what you committed. | gitql drift | Screen: gitql drift |
| 8 | B | Postgres, MySQL, SQL Server and Oracle. | 4 engines | B to camera |
| 9 | A | It's in beta. Comment GITQL before another column goes. | Comment GITQL | A to camera |

Caption:

```
A column disappears from production, and nobody can say who dropped it.

Your code has git blame. GitQL by Noesis gives your schema the same thing. Every change is a commit with an author and a message, so gitql log and gitql blame tell you who changed what.

Changes made by hand, outside GitQL, show up with gitql drift: it compares the live database with what you committed.

PostgreSQL, MySQL, SQL Server and Oracle. In beta and free while it is.

Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-12 09:30 · Ten lakh, not one million
- Product: embed · keyword: EMBED · ~24s spoken · hook #13 Before And After, On Screen (84)
- Set-up: A on camera holding a phone with a dashboard on it. Screen-record the Embed number format setting.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Ten lakh, not one million. Users notice. | 10,00,000 ≠ 1,000,000 | A to camera, holds up phone |
| 2 | B | Selling to India? Western commas look like a bug. | Looks like a bug | B to camera |
| 3 | A | Embed formats lakh and crore out of the box. | Lakh and crore, built in | Screen: same number, both formats |
| 4 | B | Inside your own product, in your own theme. | In your product, your theme | Screen: dashboard in an app |
| 5 | A | It connects read-only to Postgres, MySQL and four more. | Read-only connectors | Screen: datasource list |
| 6 | B | There's a free development workspace to try it. | Free dev workspace | B to camera |
| 7 | A | Comment EMBED. Your users will notice. | Comment EMBED | A to camera |

Caption:

```
Ten lakh, not one million. If your customers are in India, international number formatting reads like a bug.

Embed by Noesis formats lakh and crore out of the box, inside the dashboards you embed in your own SaaS, themed to match your product.

There's a free development workspace, then INR plans paid by UPI.

Comment EMBED and we'll DM you the link.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-12 13:30 · "We already use Flyway."
- Product: gitql · keyword: GITQL · ~30s spoken · hook #12 The Objection (83)
- Set-up: Two-person exchange. A plays the sceptic, B answers. Cut between you on every line.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | "We already use Flyway." Fine. Watch this. | "We already use Flyway." | A, arms crossed |
| 2 | B | Flyway runs migration scripts that you write. | Flyway: scripts you write | B to camera |
| 3 | B | GitQL tracks the schema itself. | GitQL: tracks the schema | Screen: gitql snapshot |
| 4 | B | Every table, view and procedure, snapshotted. | Tables · views · procs | Screen: snapshot output |
| 5 | A | So I diff objects, not lines? | Diff objects, not lines | A, curious |
| 6 | B | Yes. Branch and merge them like code. | Branch · merge | Screen: gitql diff |
| 7 | B | Then it writes the migration plan for you. | It writes the plan | Screen: gitql plan --out |
| 8 | B | Nothing runs until you apply a plan you reviewed. | You review. Then apply. | Screen: gitql apply --dry-run |
| 9 | A | Okay. Keep Flyway. Try GitQL. Comment GITQL. | Comment GITQL | A, nods |

Caption:

```
"We already use Flyway." Fair. Here's the difference.

Flyway and Liquibase run an ordered list of migration scripts that you write. GitQL by Noesis tracks the schema itself: it snapshots your tables, views and procedures, diffs and merges them like code, and then generates the migration plan for you.

Nothing runs against your database until you run gitql apply on a plan you've reviewed.

In beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-13 09:30 · Lineage now maps PostgreSQL
- Product: lineage · keyword: LINEAGE · ~28s spoken · hook #3 Nobody Tells You (80)
- Set-up: B on camera. Screen-record one scan against a Postgres dev database you own (never a customer one).

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Who calls this Postgres function? Nobody knows. | Who calls this function? | B to camera |
| 2 | A | Lineage scans PostgreSQL now, not just SQL Server. | Now on PostgreSQL | A to camera |
| 3 | B | It's on PyPI, so uvx runs it with no install. | uvx noesis-lineage | Screen: uvx noesis-lineage --help |
| 4 | B | Point it at your database. The session is read-only. | Read-only session | Screen: scan --dialect postgres ... |
| 5 | A | You get every function, view and table. | Every function, view, table | Screen: the map |
| 6 | A | And what each one reads, writes and calls. | Reads · writes · calls | Screen: click a function |
| 7 | B | Render it to one HTML file. It works offline. | 1 offline HTML file | Screen: render command |
| 8 | A | Comment LINEAGE. Then go refactor that function. | Comment LINEAGE | A to camera |

Caption:

```
You can't safely refactor a Postgres function when nobody knows what calls it.

Lineage by Noesis now scans PostgreSQL as well as SQL Server. It's on PyPI, so this runs it with nothing to install:

uvx noesis-lineage scan --dialect postgres --server db.internal --database app --user readonly -o app.json

The session runs as READ ONLY. You get every table, view and function, and what each one reads, writes and calls. Render it to one offline HTML file.

Free and open source. Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-13 13:30 · The tenant ID belongs on the server
- Product: embed · keyword: EMBED · ~28s spoken · hook #2 Negative Command (51)
- Set-up: A on camera, B at a whiteboard or holding a sheet of paper with 'tenant_id' on it.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 1 edited request leaks another customer's data. | 1 edited request | A to camera |
| 2 | B | That happens when the tenant ID comes from the browser. | Tenant ID from the browser ✗ | B holds the paper, crosses it out |
| 3 | A | In Embed, your server mints a short-lived signed token. | Your server signs a token | Screen: token route code |
| 4 | B | The tenant comes only from that token. | Tenant = token only | B to camera |
| 5 | B | And we add the filter on our server, every query. | Filter added server-side | Screen: query with tenant filter |
| 6 | A | Every embeddable dataset must name its tenant column. | Tenant column required | Screen: dataset settings |
| 7 | A | Edit the request all you like. The token decides. | The token decides | A to camera |
| 8 | B | Comment EMBED, before 1 edited request does damage. | Comment EMBED | B to camera |

Caption:

```
If the tenant ID comes from the browser, one edited request is all it takes for a customer to see someone else's data.

In Embed by Noesis, your server mints a short-lived signed token from its own session. The tenant filter comes only from that verified token and is injected on our server, on every query. Every embeddable dataset has to declare its tenant column.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-13 21:30 · Production stopped matching
- Product: gitql · keyword: GITQL · ~26s spoken · hook #3 Nobody Tells You (87)
- Set-up: B on camera, late-evening lamp light. Screen-record gitql drift in a CI log or terminal.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Production doesn't match your migrations. Nobody noticed. | Nobody noticed | B to camera |
| 2 | A | Someone added an index by hand. | 1 index, by hand | A to camera |
| 3 | A | Someone hotfixed a proc at 2am. | 1 proc, hotfixed | A, shrug |
| 4 | B | gitql drift compares the live database with your commits. | gitql drift | Screen: drift output |
| 5 | B | It lists every object that differs. | Every difference, listed | Screen: drift detail |
| 6 | B | Put it in CI, and the pipeline fails on drift. | Fails the pipeline | Screen: CI step |
| 7 | A | So production matches again, and somebody noticed. | Somebody noticed | A to camera |
| 8 | B | Make production match. Comment GITQL for the beta. | Comment GITQL | B to camera |

Caption:

```
Production stopped matching your migrations months ago. An index added by hand, a hotfixed proc, and nobody noticed.

gitql drift compares a live database with the schema you committed to Git. Run it in CI and the pipeline fails when they differ, so drift gets caught the day it happens.

GitQL by Noesis is in beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-14 09:30 · Give your AI agent the map
- Product: lineage · keyword: LINEAGE · ~28s spoken · hook #3 Nobody Tells You (52)
- Set-up: A on camera, laptop open with Claude Code. Screen-record an agent calling a lineage tool on a demo lineage.json.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Your agent can't see these 3 procs. | Your agent can't see them | A to camera |
| 2 | B | So it writes a migration that breaks all 3. | Breaks all 3 | B to camera |
| 3 | A | Lineage has an MCP server for Claude Code. | Lineage MCP server | Screen: claude mcp add |
| 4 | A | Your agent asks for the impact before it writes. | Impact first, then code | Screen: agent calls lineage_impact |
| 5 | B | It runs locally and uploads nothing. | Local. Uploads nothing. | B to camera |
| 6 | B | There's no share tool in it at all. | No share tool | Screen: tool list |
| 7 | A | Comment LINEAGE, so your agent can see them. | Comment LINEAGE | A to camera |

Caption:

```
Your AI agent doesn't know what reads that table, so it writes a migration that breaks procs it never saw.

Lineage by Noesis ships an MCP server. Claude Code and other agents can summarise your lineage.json, find objects and trace the downstream impact of a table or column before they change anything.

It runs locally over stdio and uploads nothing. There's no share tool, and database passwords never pass through the model.

Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-14 13:30 · Which one should you try first?
- Product: studio · keyword: none · ~26s spoken · hook #16 The Verbatim Question (100)
- Set-up: Both on camera. A asks, B answers fast. Three quick cuts, one per product.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Which tool first? Depends on 1 question. | Which one first? | Both in frame |
| 2 | B | Scared to change your database? Start with Lineage. | Scared to change it? Lineage | B, point at camera |
| 3 | B | Customers asking for dashboards? Embed. | Customers want dashboards? Embed | Cut |
| 4 | B | Schema changes going out by hand? GitQL. | Hand-run migrations? GitQL | Cut |
| 5 | A | Two are live today. GitQL is in beta. | 2 live · 1 beta | A to camera |
| 6 | A | Comment the name of the one you need. | Comment the name | A to camera |
| 7 | B | We'll DM you the link. Which one first? | Which one first? | Both in frame |

Caption:

```
Which Noesis tool should you try first? It depends on one question.

Scared to change your database because nobody knows what depends on what? Start with Lineage.
Customers asking for dashboards inside your product? Embed.
Schema changes still going out as hand-written scripts? GitQL.

Comment LINEAGE, EMBED or GITQL and we'll DM you the right link.

#database #saas #devtools
```
