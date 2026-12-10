# Founder on-camera reels, 11 to 20 Dec 2026

A and B are the two co-founders. One speaker per beat; cut on every line. Screen shots use a demo or dev database you own. Numbers in hooks (400 procs, 50 customers, 200 lines, 20 people) are illustrative examples, not customer stories.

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
- Product: lineage · keyword: LINEAGE · ~26s spoken · hook #3 Nobody Tells You (81)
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
- Product: gitql · keyword: GITQL · ~26s spoken · hook #21 Mid-Sentence Start (63)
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
- Product: embed · keyword: EMBED · ~20s spoken · hook #13 Before And After, On Screen (84)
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
- Product: gitql · keyword: GITQL · ~22s spoken · hook #12 The Objection (83)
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
- Product: lineage · keyword: LINEAGE · ~24s spoken · hook #3 Nobody Tells You (80)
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
- Product: embed · keyword: EMBED · ~25s spoken · hook #2 Negative Command (51)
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
- Product: gitql · keyword: GITQL · ~22s spoken · hook #3 Nobody Tells You (87)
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
- Product: lineage · keyword: LINEAGE · ~20s spoken · hook #3 Nobody Tells You (52)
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
- Product: studio · keyword: none · ~18s spoken · hook #16 The Verbatim Question (100)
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

## 2026-12-15 09:30 · Who gets the discount? The proc knows
- Product: lineage · keyword: LINEAGE · ~20s spoken · hook #3 Nobody Tells You (81)
- Set-up: A on camera, B off camera. Screen-record the procedure panel in the Lineage viewer on a demo database.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Who gets the discount? Only the proc knows. | Who gets the discount? | A to camera, holds up a printout |
| 2 | B | So where is the rule? | Where's the rule? | B, off camera |
| 3 | A | Buried in a WHERE, a JOIN and a HAVING. | WHERE · JOIN · HAVING | Screen: the proc's SQL, scrolling |
| 4 | A | Lineage pulls those out for every procedure. | Rules, per procedure | Screen: click the proc in the map |
| 5 | B | Filters, joins and aggregations, listed in plain view. | Filters · joins · aggregations | Screen: the business-rules panel |
| 6 | A | It's not documentation. It's what you read when there isn't any. | When there are no docs | A to camera |
| 7 | B | Comment LINEAGE. Find out who gets the discount. | Comment LINEAGE | B steps into frame |

Caption:

```
Nobody wrote down who gets the discount. The stored procedure knows, and the rule is buried in a WHERE, a JOIN and a HAVING.

Lineage by Noesis pulls the business rules out of every procedure it scans: the filters, the joins and the aggregations, next to the tables it reads and writes.

It's not a replacement for documentation. It's what you read when there isn't any.

SQL Server and PostgreSQL. Free and open source. Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-15 13:30 · Formatting isn't a schema change
- Product: gitql · keyword: GITQL · ~18s spoken · hook #13 Before And After, On Screen (55)
- Set-up: B on camera at the laptop. Screen-record a line diff in Git, then gitql diff on the same change.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | You reformatted 1 view. The diff lit up. | 1 view. 200 red lines. | B to camera, laptop turned to lens |
| 2 | A | So did anything actually change? | Did anything change? | A, leaning in |
| 3 | B | A text diff can't tell you. It compares lines. | Text diffs compare lines | Screen: noisy git diff |
| 4 | B | gitql diff compares objects. Tables, columns, indexes, views. | GitQL compares objects | Screen: gitql diff |
| 5 | B | Formatting doesn't show up. Real changes do. | Only real changes | Screen: the one real change |
| 6 | A | Same view, one real change. | 1 real change | A to camera |
| 7 | B | Comment GITQL, and reformat that view in peace. | Comment GITQL | B to camera |

Caption:

```
You reformatted one view and the text diff lit up from top to bottom. Did anything actually change?

A line diff can't tell you. GitQL by Noesis compares schema objects instead: tables, columns, indexes, views and procedures. Formatting changes don't show up as noise, so the one real change is the only thing left to review.

The red-lines count on screen is an example, not a measured number.

In beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-16 09:30 · Don't spend months on customer dashboards
- Product: embed · keyword: EMBED · ~21s spoken · hook #1 Cost Confession (78)
- Set-up: Both on camera. A plays the dev with a long to-do list on a sticky note, B answers. Screen-record the dashboard editor.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | You don't have months to build customer dashboards. | No months to spare | A, holding a long sticky note |
| 2 | B | And your customers still want them inside your app. | Inside your app | B to camera |
| 3 | B | With Embed, you connect your database read-only. | 1 read-only connection | Screen: add a datasource |
| 4 | B | Define a dataset with a tenant column. | Dataset + tenant column | Screen: dataset settings |
| 5 | A | Then build the dashboard, or describe it and edit the draft. | Build it, or describe it | Screen: visual editor |
| 6 | B | Drop in the React component or the web component. | React or web component | Screen: the SDK snippet |
| 7 | A | Comment EMBED, and skip the months. | Comment EMBED | A crumples the sticky note |

Caption:

```
Your customers want dashboards inside the software they pay for. You don't have months to build them.

With Embed by Noesis you connect PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake or ClickHouse with a read-only user, define datasets with a tenant column, and build dashboards in a visual editor, or describe one and edit the AI draft.

Then drop in the React component or the web component. Each customer sees only their own data, enforced on every query.

There's a free development workspace. Comment EMBED and we'll DM you the link.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-16 13:30 · Where does this number come from?
- Product: lineage · keyword: LINEAGE · ~18s spoken · hook #16 The Verbatim Question (84)
- Set-up: A on camera pointing at a report on a second screen. Screen-record an upstream impact query.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Where does your revenue number come from? | Where does this come from? | A points at a report |
| 2 | B | Most people only trace downstream. What breaks. | Downstream: what breaks | B to camera |
| 3 | B | Lineage traces upstream too. Where the data comes from. | Upstream: where it's from | Screen: impact -d up |
| 4 | A | Down to the column, through views and procs. | Column by column | Screen: impact -c ... -d both |
| 5 | A | Every hop, with the object that writes it. | Every hop listed | Screen: the path in the map |
| 6 | B | Comment LINEAGE, and know where your number comes from. | Comment LINEAGE | B to camera |

Caption:

```
Someone asks where the revenue number on a report comes from, and nobody can answer.

Lineage by Noesis traces both directions. Downstream shows what breaks if you change something. Upstream shows where the data comes from, column by column, through views and stored procedures.

noesis-lineage impact -i sales.json Sales.SalesOrderHeader -c TotalDue -d both --max-depth 3

Free and open source, for SQL Server and PostgreSQL. Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-17 09:30 · The plan warns before it drops
- Product: gitql · keyword: GITQL · ~20s spoken · hook #3 Nobody Tells You (58)
- Set-up: B on camera, A off camera. Screen-record gitql plan output with a destructive-step warning, then gitql apply --dry-run.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | 1 DROP COLUMN. Did anyone warn you? | 1 DROP COLUMN. Warned? | B to camera |
| 2 | A | Usually it's line 40 of a script nobody read. | Line 40. Unread. | A, off camera |
| 3 | B | gitql plan writes the migration in dependency order. | Dependency-ordered plan | Screen: gitql plan --out |
| 4 | B | Destructive steps get a warning before they run. | Warning before it drops | Screen: the warning |
| 5 | B | Then gitql apply --dry-run, before anything executes. | Dry run first | Screen: apply --dry-run |
| 6 | A | So the drop happens on purpose, or not at all. | On purpose, or not at all | A steps in |
| 7 | B | Comment GITQL before the next DROP COLUMN. | Comment GITQL | B to camera |

Caption:

```
One DROP COLUMN, on line 40 of a migration script nobody read closely.

gitql plan writes the migration for you in dependency order and flags destructive steps with a warning. Then gitql apply --dry-run shows what would run before anything executes. Nothing touches the database until you run gitql apply on a plan you reviewed.

GitQL by Noesis is in beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-17 13:30 · Stop exporting the Monday dashboard
- Product: embed · keyword: EMBED · ~14s spoken · hook #2 Negative Command (61)
- Set-up: A on camera with a spreadsheet open, looking tired. Screen-record the schedule settings in Embed.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 20 people want this dashboard every Monday. | 20 people. Every Monday. | A, sighing at a spreadsheet |
| 2 | B | So you export it, every single Monday. | Export. Again. | B to camera |
| 3 | B | Embed sends dashboards by email on a schedule. | Scheduled email reports | Screen: schedule settings |
| 4 | A | Up to 20 recipients, and every delivery is logged. | Up to 20 · every send logged | Screen: delivery log |
| 5 | B | Comment EMBED, and stop exporting it every Monday. | Comment EMBED | A closes the laptop |

Caption:

```
Twenty people want the same dashboard every Monday, so someone exports it every Monday.

Embed by Noesis sends dashboards by email on a schedule, to up to 20 recipients, and logs every delivery.

The same dashboards live inside your product for your customers, with the tenant filter enforced on our server.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-18 09:30 · What broke, and who changed it?
- Product: studio · keyword: none · ~18s spoken · hook #21 Mid-Sentence Start (81)
- Set-up: Both on camera. A asks, B answers the first half, A the second. Screen-record lineage impact, then gitql log.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | You changed 1 table. What broke? | What broke? What changed? | Both in frame |
| 2 | B | What breaks is a dependency question. That's Lineage. | Depends on it? Lineage | Screen: impact -d down |
| 3 | B | It shows every view and proc that reads that table. | Every reader, listed | Screen: the map |
| 4 | A | What changed, and who, is a history question. That's GitQL. | Who changed it? GitQL | Screen: gitql log |
| 5 | A | Every schema change is a commit, with blame. | Commits + blame | Screen: gitql blame |
| 6 | B | Change the table anyway. Comment LINEAGE or GITQL. | Comment LINEAGE or GITQL | Both in frame |

Caption:

```
You changed one table. Two questions follow: what broke, and what exactly changed?

What breaks is a dependency question. Lineage by Noesis shows every view, function and procedure that reads or writes that table.

What changed, and who changed it, is a history question. GitQL by Noesis keeps every schema change as a commit, so gitql log and gitql blame answer it.

Lineage is free and open source. GitQL is in beta. Comment LINEAGE or GITQL and we'll DM you the link.

#database #sqlserver #postgresql
```

## 2026-12-18 13:30 · One binary. No Oracle client.
- Product: gitql · keyword: GITQL · ~14s spoken · hook #13 Before And After, On Screen (63)
- Set-up: B on camera holding a laptop. Screen-record downloading and running the single gitql binary.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | No Oracle client. No ODBC. 1 binary. | 1 binary. Nothing else. | B to camera |
| 2 | A | So I don't install drivers first? | No drivers? | A, surprised |
| 3 | B | GitQL is one static binary for Windows, macOS and Linux. | Windows · macOS · Linux | Screen: the download |
| 4 | B | Same commands on Postgres, MySQL, SQL Server and Oracle. | 4 engines, same commands | Screen: gitql target add |
| 5 | A | Comment GITQL. 1 binary, and you're in. | Comment GITQL | A to camera |

Caption:

```
No Oracle Instant Client. No ODBC runtime. One binary.

GitQL by Noesis ships as a single static binary for Windows, macOS and Linux, with the same commands on PostgreSQL, MySQL, SQL Server and Oracle.

It's in beta, and free during the beta. Comment GITQL and we'll DM you the waitlist.

#postgresql #database #devops
```

## 2026-12-19 09:30 · A dashboard tool shouldn't change 1 row
- Product: embed · keyword: EMBED · ~14s spoken · hook #2 Negative Command (78)
- Set-up: A on camera. Screen-record the datasource screen showing a read-only user, and the query timeout setting.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Your dashboard tool shouldn't change 1 row. | Shouldn't change 1 row | A to camera |
| 2 | B | Embed connects with a read-only user by default. | Read-only user | Screen: datasource screen |
| 3 | B | Queries have timeouts and row caps. | Timeouts + row caps | Screen: settings |
| 4 | A | Even a write-capable login runs in a transaction that can't persist. | Writes never persist | A to camera |
| 5 | B | Comment EMBED. Not 1 row changes. | Comment EMBED | B to camera |

Caption:

```
A dashboard tool shouldn't be able to change a single row in your database.

Embed by Noesis connects with a read-only user by default, with statement timeouts and row caps on every query. If an admin explicitly accepts a write-capable login, queries still run in a transaction that can't persist.

Datasource credentials are encrypted and every workspace keeps an audit log.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-19 13:30 · 3 things we will never ask for
- Product: studio · keyword: none · ~22s spoken · hook #12 The Objection (78)
- Set-up: Both on camera, side by side. Count on fingers. No screen recording needed.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 3 things we will never ask for. | 3 things we never ask for | Both in frame |
| 2 | B | 1. sa on your SQL Server. | 1. sa | B, one finger |
| 3 | B | Lineage needs VIEW DEFINITION. That's it. | VIEW DEFINITION only | B to camera |
| 4 | A | 2. Your schema on our servers. | 2. Your schema | A, two fingers |
| 5 | A | GitQL history lives in your own Git repo. | History stays in your Git | A to camera |
| 6 | B | 3. A tenant ID from the browser. | 3. Tenant ID from the browser | B, three fingers |
| 7 | B | Embed takes it only from a signed token. | Signed token only | B to camera |
| 8 | A | Comment the tool you want. All 3 are linked. | Comment the name | Both in frame |

Caption:

```
Three things we will never ask you for.

1. sa on your SQL Server. A Lineage by Noesis scan needs VIEW DEFINITION and reads catalog views.
2. Your schema on our servers. GitQL by Noesis keeps your schema history in your own Git repository.
3. A tenant ID from the browser. Embed by Noesis takes the tenant only from a signed token your server mints.

Comment LINEAGE, GITQL or EMBED and we'll DM you the link.

#database #security #buildinpublic
```

## 2026-12-20 09:30 · Inherited a database? The first hour
- Product: lineage · keyword: LINEAGE · ~18s spoken · hook #5 Time Collapse (81)
- Set-up: B on camera with a coffee, Sunday-morning feel. Screen-record a scan, render and the map, on a demo database.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | B | You inherited 1 database. Here's the first hour. | Inherited 1 database | B to camera, coffee |
| 2 | B | Minute 1: scan it with a read-only login. | Min 1: read-only scan | Screen: uvx noesis-lineage scan |
| 3 | A | Minute 5: render the map. One HTML file. | Min 5: render the map | Screen: render command |
| 4 | A | Then find the objects everything depends on. | What everything depends on | Screen: map, biggest node |
| 5 | B | Check what failed to parse. That's where to look first. | Read the failures first | Screen: parse status |
| 6 | A | Comment LINEAGE. Make your first hour count. | Comment LINEAGE | A to camera |

Caption:

```
You've just inherited a database nobody documented. Here's a first hour that tells you something.

1. Scan it with a read-only login: uvx noesis-lineage scan --server sql01 --database Sales --user report_reader -o sales.json
2. Render it: uvx noesis-lineage render -i sales.json -o sales.html. One offline HTML file.
3. Find the objects everything else depends on.
4. Check the parse status. What failed or parsed partly is where to look first.

Lineage by Noesis is free and open source, for SQL Server and PostgreSQL. Nothing is uploaded. Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-20 13:30 · Your agent can write the token route
- Product: embed · keyword: EMBED · ~16s spoken · hook #2 Negative Command (84)
- Set-up: A on camera at the laptop with Claude Code open. Screen-record the agent using the Embed skill on a demo app.

| # | Who | Say | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Stop hand-writing token routes. Your agent can. | Stop hand-writing token routes | A to camera |
| 2 | B | Embed has a Claude skill and an MCP server. | Claude skill + MCP server | Screen: Claude Code |
| 3 | A | It writes the token route and the client component. | Token route + component | Screen: the generated route |
| 4 | B | It mints short-lived test tokens and runs the go-live checklist. | Test tokens + go-live checks | Screen: checklist output |
| 5 | A | Comment EMBED. Let your agent write the token route. | Comment EMBED | A to camera |

Caption:

```
Stop hand-writing the token route for your embedded dashboards. Your coding agent can do it.

Embed by Noesis ships a Claude skill and an MCP server. Claude Code can write the server-side token route and the client component, mint short-lived test tokens and run the go-live checklist with you.

The tenant still comes only from the signed token your server mints, and the filter is injected on our server.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```
