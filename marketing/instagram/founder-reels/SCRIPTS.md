# Founder on-camera reels, 11 to 20 Dec 2026

Spoken lines are Hinglish (English meaning in brackets). On-screen text and captions stay English. A and B are the two co-founders; one speaker per beat, cut on every line. Screen shots use a demo or dev database you own. Numbers in hooks (400 procs, 50 customers, 200 lines, 20 people, line 40) are illustrative examples, not customer stories.

## 2026-12-11 09:30 · Meet the founders
- Product: studio · keyword: none · ~28s spoken · hook #24 The Reveal
- Set-up: Both on camera, side by side, at your desk. Phone at eye level, 0.5 m away. Natural light from a window in front of you.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Do founders. Noesis ab sirf teen tools. <br>_(Two founders. We cut Noesis to three tools.)_ | 2 founders. 3 tools. | Both in frame, A talks |
| 2 | B | Teeno un databases ke liye jo aap already chala rahe ho. <br>_(All three work on the databases you already run.)_ | For the databases you already run | Cut to B, tighter |
| 3 | A | Lineage batata hai kaun si table kaun padhta aur likhta hai. <br>_(Lineage maps what reads and writes every table.)_ | Lineage · free, open source | A, then screen: the lineage map |
| 4 | A | SQL Server aur Postgres. Free aur open source. <br>_(SQL Server and Postgres. Free and open source.)_ | SQL Server + PostgreSQL | Screen: map, click a table |
| 5 | B | Embed aapke SaaS ke andar dashboards daalta hai. <br>_(Embed puts dashboards inside your SaaS.)_ | Embed · dashboards in your SaaS | B, then screen: a dashboard |
| 6 | B | Har customer ko sirf apna data dikhta hai. <br>_(Each customer sees only their own data.)_ | Each customer sees only theirs | Screen: two tenants side by side |
| 7 | A | GitQL matlab aapke schema ke liye Git. Branch, diff, merge. <br>_(GitQL is Git for your schema. Branch, diff, merge.)_ | GitQL · Git for your schema | A, then screen: gitql diff |
| 8 | A | Ye abhi beta mein hai, aur beta tak free. <br>_(That one's in beta, and free while it is.)_ | Beta · free | A to camera |
| 9 | B | Roz ek tool, real screens pe. Founders ko follow karo. <br>_(One tool a day, on real screens. Follow the founders.)_ | Follow for the demos | Both in frame |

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
- Product: lineage · keyword: LINEAGE · ~26s spoken · hook #3 Nobody Tells You
- Set-up: A on camera with the laptop visible. Screen-record the terminal and the map separately.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 400 procs, aur ek table drop nahi hoti. <br>_(400 procs, and you can't drop one table.)_ | 400 procs. Can't drop 1 table. | A to camera, laptop behind |
| 2 | A | Kyunki pata nahi use kaun padhta hai. <br>_(Because nobody knows what still reads it.)_ | Nobody knows what reads it | Push in |
| 3 | B | Toh ek Lineage scan chalao. <br>_(So run one Lineage scan.)_ | 1 read-only scan | Screen: uvx noesis-lineage scan ... |
| 4 | B | Ye sirf catalog padhta hai. Aapka data kabhi nahi. <br>_(It reads the catalog. Never your data.)_ | Catalog only. Never data. | B to camera |
| 5 | B | Phir us ek table ka impact maango. <br>_(Then ask for the impact on that one table.)_ | impact -d down | Screen: noesis-lineage impact ... -d down |
| 6 | B | Har downstream proc aur view, ek list mein. <br>_(Every downstream proc and view, in one list.)_ | Every downstream object | Screen: the impact list |
| 7 | A | Ya map kholo aur table pe click karo. <br>_(Or open the map and click the table.)_ | Click the table | Screen: map, click a table |
| 8 | A | List khaali? Drop kar do. <br>_(Empty list? Drop it.)_ | Empty list? Drop it. | A to camera |
| 9 | A | Khaali nahi? Ab pata hai kisse poochna hai. <br>_(Not empty? Now you know who to ask.)_ | Not empty? Ask them. | A to camera |
| 10 | B | LINEAGE comment karo, aur woh table drop karo. <br>_(Comment LINEAGE, and go drop that table.)_ | Comment LINEAGE | B to camera |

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
- Product: gitql · keyword: GITQL · ~26s spoken · hook #21 Mid-Sentence Start
- Set-up: B on camera, A off camera asking the question. Screen-record the terminal.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Production se ek column gayab. Drop kisne kiya? <br>_(A column vanished from production. Who dropped it?)_ | 1 column gone. Who? | B to camera, serious |
| 2 | A | Code mein git blame hota hai. Schema mein kyun nahi? <br>_(Your code has git blame. Why doesn't your schema?)_ | Code has git blame | A from off camera, cut to B |
| 3 | B | GitQL mein har schema change ek commit hai. <br>_(In GitQL, every schema change is a commit.)_ | Schema changes = commits | Screen: gitql commit -m |
| 4 | B | Har commit ka author aur message hota hai. <br>_(Each one has an author and a message.)_ | Author + message | Screen: commit detail |
| 5 | B | gitql log aur gitql blame batate hain kisne kya badla. <br>_(gitql log and gitql blame show who changed what.)_ | gitql log · gitql blame | Screen: gitql log |
| 6 | A | Aur agar koi production mein haath se edit kare? <br>_(And when someone edits production by hand?)_ | Edited by hand? | A, off camera |
| 7 | B | gitql drift live ko aapke commit se compare karta hai. <br>_(gitql drift compares live with what you committed.)_ | gitql drift | Screen: gitql drift |
| 8 | B | Postgres, MySQL, SQL Server aur Oracle. <br>_(Postgres, MySQL, SQL Server and Oracle.)_ | 4 engines | B to camera |
| 9 | A | Beta mein hai. Agla column jaane se pehle GITQL comment karo. <br>_(It's in beta. Comment GITQL before another column goes.)_ | Comment GITQL | A to camera |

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
- Product: embed · keyword: EMBED · ~20s spoken · hook #13 Before And After, On Screen
- Set-up: A on camera holding a phone with a dashboard on it. Screen-record the Embed number format setting.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Das lakh, one million nahi. Users dekhte hain. <br>_(Ten lakh, not one million. Users notice.)_ | 10,00,000 ≠ 1,000,000 | A to camera, holds up phone |
| 2 | B | India mein bech rahe ho? Western commas bug lagte hain. <br>_(Selling to India? Western commas look like a bug.)_ | Looks like a bug | B to camera |
| 3 | A | Embed lakh aur crore format khud karta hai. <br>_(Embed formats lakh and crore out of the box.)_ | Lakh and crore, built in | Screen: same number, both formats |
| 4 | B | Aapke apne product mein, aapki apni theme mein. <br>_(Inside your own product, in your own theme.)_ | In your product, your theme | Screen: dashboard in an app |
| 5 | A | Postgres, MySQL aur chaar aur se read-only connect hota hai. <br>_(It connects read-only to Postgres, MySQL and four more.)_ | Read-only connectors | Screen: datasource list |
| 6 | B | Try karne ke liye free development workspace hai. <br>_(There's a free development workspace to try it.)_ | Free dev workspace | B to camera |
| 7 | A | EMBED comment karo. Users dekh lenge. <br>_(Comment EMBED. Your users will notice.)_ | Comment EMBED | A to camera |

Caption:

```
Ten lakh, not one million. If your customers are in India, international number formatting reads like a bug.

Embed by Noesis formats lakh and crore out of the box, inside the dashboards you embed in your own SaaS, themed to match your product.

There's a free development workspace, then INR plans paid by UPI.

Comment EMBED and we'll DM you the link.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-12 13:30 · "We already use Flyway."
- Product: gitql · keyword: GITQL · ~22s spoken · hook #12 The Objection
- Set-up: Two-person exchange. A plays the sceptic, B answers. Cut between you on every line.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | "Hum Flyway use karte hain." Ye dekho. <br>_("We already use Flyway." Fine. Watch this.)_ | "We already use Flyway." | A, arms crossed |
| 2 | B | Flyway woh migration scripts chalata hai jo aap likhte ho. <br>_(Flyway runs migration scripts that you write.)_ | Flyway: scripts you write | B to camera |
| 3 | B | GitQL khud schema ko track karta hai. <br>_(GitQL tracks the schema itself.)_ | GitQL: tracks the schema | Screen: gitql snapshot |
| 4 | B | Har table, view aur procedure ka snapshot. <br>_(Every table, view and procedure, snapshotted.)_ | Tables · views · procs | Screen: snapshot output |
| 5 | A | Matlab main lines nahi, objects diff karunga? <br>_(So I diff objects, not lines?)_ | Diff objects, not lines | A, curious |
| 6 | B | Haan. Code ki tarah branch aur merge karo. <br>_(Yes. Branch and merge them like code.)_ | Branch · merge | Screen: gitql diff |
| 7 | B | Phir migration plan woh khud likhta hai. <br>_(Then it writes the migration plan for you.)_ | It writes the plan | Screen: gitql plan --out |
| 8 | B | Jab tak reviewed plan apply na karo, kuch nahi chalta. <br>_(Nothing runs until you apply a plan you reviewed.)_ | You review. Then apply. | Screen: gitql apply --dry-run |
| 9 | A | Okay. Flyway rakho. GitQL try karo. GITQL comment karo. <br>_(Okay. Keep Flyway. Try GitQL. Comment GITQL.)_ | Comment GITQL | A, nods |

Caption:

```
"We already use Flyway." Fair. Here's the difference.

Flyway and Liquibase run an ordered list of migration scripts that you write. GitQL by Noesis tracks the schema itself: it snapshots your tables, views and procedures, diffs and merges them like code, and then generates the migration plan for you.

Nothing runs against your database until you run gitql apply on a plan you've reviewed.

In beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-13 09:30 · Lineage now maps PostgreSQL
- Product: lineage · keyword: LINEAGE · ~24s spoken · hook #3 Nobody Tells You
- Set-up: B on camera. Screen-record one scan against a Postgres dev database you own (never a customer one).

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Ye Postgres function kaun call karta hai? <br>_(Who calls this Postgres function? Nobody knows.)_ | Who calls this function? | B to camera |
| 2 | A | Lineage ab PostgreSQL bhi scan karta hai, sirf SQL Server nahi. <br>_(Lineage scans PostgreSQL now, not just SQL Server.)_ | Now on PostgreSQL | A to camera |
| 3 | B | PyPI pe hai, toh uvx se bina install ke chalta hai. <br>_(It's on PyPI, so uvx runs it with no install.)_ | uvx noesis-lineage | Screen: uvx noesis-lineage --help |
| 4 | B | Database pe point karo. Session read-only hota hai. <br>_(Point it at your database. The session is read-only.)_ | Read-only session | Screen: scan --dialect postgres ... |
| 5 | A | Har function, view aur table milta hai. <br>_(You get every function, view and table.)_ | Every function, view, table | Screen: the map |
| 6 | A | Aur har ek kya padhta, likhta aur call karta hai. <br>_(And what each one reads, writes and calls.)_ | Reads · writes · calls | Screen: click a function |
| 7 | B | Ek HTML file mein render karo. Offline chalti hai. <br>_(Render it to one HTML file. It works offline.)_ | 1 offline HTML file | Screen: render command |
| 8 | A | LINEAGE comment karo. Phir woh function refactor karo. <br>_(Comment LINEAGE. Then go refactor that function.)_ | Comment LINEAGE | A to camera |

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
- Product: embed · keyword: EMBED · ~25s spoken · hook #2 Negative Command
- Set-up: A on camera, B at a whiteboard or holding a sheet of paper with 'tenant_id' on it.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 1 edited request, doosre customer ka data leak. <br>_(1 edited request leaks another customer's data.)_ | 1 edited request | A to camera |
| 2 | B | Ye tab hota hai jab tenant ID browser se aati hai. <br>_(That happens when the tenant ID comes from the browser.)_ | Tenant ID from the browser ✗ | B holds the paper, crosses it out |
| 3 | A | Embed mein aapka server ek short-lived signed token banata hai. <br>_(In Embed, your server mints a short-lived signed token.)_ | Your server signs a token | Screen: token route code |
| 4 | B | Tenant sirf usi token se aata hai. <br>_(The tenant comes only from that token.)_ | Tenant = token only | B to camera |
| 5 | B | Aur filter hum apne server pe lagate hain, har query pe. <br>_(And we add the filter on our server, every query.)_ | Filter added server-side | Screen: query with tenant filter |
| 6 | A | Har embeddable dataset ko apna tenant column batana padta hai. <br>_(Every embeddable dataset must name its tenant column.)_ | Tenant column required | Screen: dataset settings |
| 7 | A | Request jitna chahe edit karo. Token decide karta hai. <br>_(Edit the request all you like. The token decides.)_ | The token decides | A to camera |
| 8 | B | EMBED comment karo, ek edited request damage kare usse pehle. <br>_(Comment EMBED, before 1 edited request does damage.)_ | Comment EMBED | B to camera |

Caption:

```
If the tenant ID comes from the browser, one edited request is all it takes for a customer to see someone else's data.

In Embed by Noesis, your server mints a short-lived signed token from its own session. The tenant filter comes only from that verified token and is injected on our server, on every query. Every embeddable dataset has to declare its tenant column.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-13 21:30 · Production stopped matching
- Product: gitql · keyword: GITQL · ~22s spoken · hook #3 Nobody Tells You
- Set-up: B on camera, late-evening lamp light. Screen-record gitql drift in a CI log or terminal.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Production migrations se match nahi karta. <br>_(Production doesn't match your migrations. Nobody noticed.)_ | Nobody noticed | B to camera |
| 2 | A | Kisi ne haath se ek index add kar diya. <br>_(Someone added an index by hand.)_ | 1 index, by hand | A to camera |
| 3 | A | Kisi ne raat 2 baje proc hotfix kiya. <br>_(Someone hotfixed a proc at 2am.)_ | 1 proc, hotfixed | A, shrug |
| 4 | B | gitql drift live database ko aapke commits se compare karta hai. <br>_(gitql drift compares the live database with your commits.)_ | gitql drift | Screen: drift output |
| 5 | B | Jo bhi object alag hai, sab list karta hai. <br>_(It lists every object that differs.)_ | Every difference, listed | Screen: drift detail |
| 6 | B | CI mein daalo, aur drift pe pipeline fail hogi. <br>_(Put it in CI, and the pipeline fails on drift.)_ | Fails the pipeline | Screen: CI step |
| 7 | A | Toh production phir match karta hai. <br>_(So production matches again, and somebody noticed.)_ | Somebody noticed | A to camera |
| 8 | B | Production match karao. Beta ke liye GITQL comment karo. <br>_(Make production match. Comment GITQL for the beta.)_ | Comment GITQL | B to camera |

Caption:

```
Production stopped matching your migrations months ago. An index added by hand, a hotfixed proc, and nobody noticed.

gitql drift compares a live database with the schema you committed to Git. Run it in CI and the pipeline fails when they differ, so drift gets caught the day it happens.

GitQL by Noesis is in beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-14 09:30 · Give your AI agent the map
- Product: lineage · keyword: LINEAGE · ~20s spoken · hook #3 Nobody Tells You
- Set-up: A on camera, laptop open with Claude Code. Screen-record an agent calling a lineage tool on a demo lineage.json.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Aapka agent ye 3 procs nahi dekhta. <br>_(Your agent can't see these 3 procs.)_ | Your agent can't see them | A to camera |
| 2 | B | Toh woh aisa migration likhta hai jo teeno tod deta hai. <br>_(So it writes a migration that breaks all 3.)_ | Breaks all 3 | B to camera |
| 3 | A | Lineage ka Claude Code ke liye MCP server hai. <br>_(Lineage has an MCP server for Claude Code.)_ | Lineage MCP server | Screen: claude mcp add |
| 4 | A | Agent likhne se pehle impact poochta hai. <br>_(Your agent asks for the impact before it writes.)_ | Impact first, then code | Screen: agent calls lineage_impact |
| 5 | B | Ye locally chalta hai aur kuch upload nahi karta. <br>_(It runs locally and uploads nothing.)_ | Local. Uploads nothing. | B to camera |
| 6 | B | Isme share tool hai hi nahi. <br>_(There's no share tool in it at all.)_ | No share tool | Screen: tool list |
| 7 | A | LINEAGE comment karo, taaki aapka agent unhe dekh sake. <br>_(Comment LINEAGE, so your agent can see them.)_ | Comment LINEAGE | A to camera |

Caption:

```
Your AI agent doesn't know what reads that table, so it writes a migration that breaks procs it never saw.

Lineage by Noesis ships an MCP server. Claude Code and other agents can summarise your lineage.json, find objects and trace the downstream impact of a table or column before they change anything.

It runs locally over stdio and uploads nothing. There's no share tool, and database passwords never pass through the model.

Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-14 13:30 · Which one should you try first?
- Product: studio · keyword: none · ~18s spoken · hook #16 The Verbatim Question
- Set-up: Both on camera. A asks, B answers fast. Three quick cuts, one per product.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Pehle kaun sa tool? 1 sawaal. <br>_(Which tool first? Depends on 1 question.)_ | Which one first? | Both in frame |
| 2 | B | Database badalne se darr lagta hai? Lineage se shuru karo. <br>_(Scared to change your database? Start with Lineage.)_ | Scared to change it? Lineage | B, point at camera |
| 3 | B | Customers dashboards maang rahe hain? Embed. <br>_(Customers asking for dashboards? Embed.)_ | Customers want dashboards? Embed | Cut |
| 4 | B | Schema changes haath se ja rahe hain? GitQL. <br>_(Schema changes going out by hand? GitQL.)_ | Hand-run migrations? GitQL | Cut |
| 5 | A | Do aaj live hain. GitQL beta mein hai. <br>_(Two are live today. GitQL is in beta.)_ | 2 live · 1 beta | A to camera |
| 6 | A | Jo chahiye uska naam comment karo. <br>_(Comment the name of the one you need.)_ | Comment the name | A to camera |
| 7 | B | Hum link DM kar denge. Pehle kaun sa? <br>_(We'll DM you the link. Which one first?)_ | Which one first? | Both in frame |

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
- Product: lineage · keyword: LINEAGE · ~20s spoken · hook #3 Nobody Tells You
- Set-up: A on camera, B off camera. Screen-record the procedure panel in the Lineage viewer on a demo database.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Discount kisko milta hai? Proc jaanta hai. <br>_(Who gets the discount? Only the proc knows.)_ | Who gets the discount? | A to camera, holds up a printout |
| 2 | B | Toh rule hai kahan? <br>_(So where is the rule?)_ | Where's the rule? | B, off camera |
| 3 | A | Ek WHERE, ek JOIN aur ek HAVING mein chhupa hai. <br>_(Buried in a WHERE, a JOIN and a HAVING.)_ | WHERE · JOIN · HAVING | Screen: the proc's SQL, scrolling |
| 4 | A | Lineage har procedure se ye nikaal deta hai. <br>_(Lineage pulls those out for every procedure.)_ | Rules, per procedure | Screen: click the proc in the map |
| 5 | B | Filters, joins aur aggregations, saaf list mein. <br>_(Filters, joins and aggregations, listed in plain view.)_ | Filters · joins · aggregations | Screen: the business-rules panel |
| 6 | A | Ye documentation nahi hai. Jab docs na ho, tab ye padho. <br>_(It's not documentation. It's what you read when there isn't any.)_ | When there are no docs | A to camera |
| 7 | B | LINEAGE comment karo. Pata karo discount kisko milta hai. <br>_(Comment LINEAGE. Find out who gets the discount.)_ | Comment LINEAGE | B steps into frame |

Caption:

```
Nobody wrote down who gets the discount. The stored procedure knows, and the rule is buried in a WHERE, a JOIN and a HAVING.

Lineage by Noesis pulls the business rules out of every procedure it scans: the filters, the joins and the aggregations, next to the tables it reads and writes.

It's not a replacement for documentation. It's what you read when there isn't any.

SQL Server and PostgreSQL. Free and open source. Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-15 13:30 · Formatting isn't a schema change
- Product: gitql · keyword: GITQL · ~18s spoken · hook #13 Before And After, On Screen
- Set-up: B on camera at the laptop. Screen-record a line diff in Git, then gitql diff on the same change.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | 1 view reformat kiya. Diff poora laal. <br>_(You reformatted 1 view. The diff lit up.)_ | 1 view. 200 red lines. | B to camera, laptop turned to lens |
| 2 | A | Toh kya sach mein kuch badla? <br>_(So did anything actually change?)_ | Did anything change? | A, leaning in |
| 3 | B | Text diff nahi bata sakta. Woh lines compare karta hai. <br>_(A text diff can't tell you. It compares lines.)_ | Text diffs compare lines | Screen: noisy git diff |
| 4 | B | gitql diff objects compare karta hai. Tables, columns, indexes, views. <br>_(gitql diff compares objects. Tables, columns, indexes, views.)_ | GitQL compares objects | Screen: gitql diff |
| 5 | B | Formatting nahi dikhti. Asli changes dikhte hain. <br>_(Formatting doesn't show up. Real changes do.)_ | Only real changes | Screen: the one real change |
| 6 | A | Wahi view, ek asli change. <br>_(Same view, one real change.)_ | 1 real change | A to camera |
| 7 | B | GITQL comment karo, aur woh view aaram se reformat karo. <br>_(Comment GITQL, and reformat that view in peace.)_ | Comment GITQL | B to camera |

Caption:

```
You reformatted one view and the text diff lit up from top to bottom. Did anything actually change?

A line diff can't tell you. GitQL by Noesis compares schema objects instead: tables, columns, indexes, views and procedures. Formatting changes don't show up as noise, so the one real change is the only thing left to review.

The red-lines count on screen is an example, not a measured number.

In beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-16 09:30 · Don't spend months on customer dashboards
- Product: embed · keyword: EMBED · ~21s spoken · hook #1 Cost Confession
- Set-up: Both on camera. A plays the dev with a long to-do list on a sticky note, B answers. Screen-record the dashboard editor.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Customer dashboards ke liye mahine nahi hain. <br>_(You don't have months to build customer dashboards.)_ | No months to spare | A, holding a long sticky note |
| 2 | B | Aur customers phir bhi unhe aapki app ke andar chahte hain. <br>_(And your customers still want them inside your app.)_ | Inside your app | B to camera |
| 3 | B | Embed ke saath database read-only connect karo. <br>_(With Embed, you connect your database read-only.)_ | 1 read-only connection | Screen: add a datasource |
| 4 | B | Tenant column ke saath ek dataset define karo. <br>_(Define a dataset with a tenant column.)_ | Dataset + tenant column | Screen: dataset settings |
| 5 | A | Phir dashboard banao, ya describe karo aur draft edit karo. <br>_(Then build the dashboard, or describe it and edit the draft.)_ | Build it, or describe it | Screen: visual editor |
| 6 | B | React component ya web component daal do. <br>_(Drop in the React component or the web component.)_ | React or web component | Screen: the SDK snippet |
| 7 | A | EMBED comment karo, aur mahine bachao. <br>_(Comment EMBED, and skip the months.)_ | Comment EMBED | A crumples the sticky note |

Caption:

```
Your customers want dashboards inside the software they pay for. You don't have months to build them.

With Embed by Noesis you connect PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake or ClickHouse with a read-only user, define datasets with a tenant column, and build dashboards in a visual editor, or describe one and edit the AI draft.

Then drop in the React component or the web component. Each customer sees only their own data, enforced on every query.

There's a free development workspace. Comment EMBED and we'll DM you the link.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-16 13:30 · Where does this number come from?
- Product: lineage · keyword: LINEAGE · ~18s spoken · hook #16 The Verbatim Question
- Set-up: A on camera pointing at a report on a second screen. Screen-record an upstream impact query.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Aapka revenue number aata kahan se hai? <br>_(Where does your revenue number come from?)_ | Where does this come from? | A points at a report |
| 2 | B | Zyada log sirf downstream trace karte hain. Kya tootega. <br>_(Most people only trace downstream. What breaks.)_ | Downstream: what breaks | B to camera |
| 3 | B | Lineage upstream bhi trace karta hai. Data kahan se aaya. <br>_(Lineage traces upstream too. Where the data comes from.)_ | Upstream: where it's from | Screen: impact -d up |
| 4 | A | Column tak, views aur procs ke through. <br>_(Down to the column, through views and procs.)_ | Column by column | Screen: impact -c ... -d both |
| 5 | A | Har hop, us object ke saath jo use likhta hai. <br>_(Every hop, with the object that writes it.)_ | Every hop listed | Screen: the path in the map |
| 6 | B | LINEAGE comment karo, aur jaano number kahan se aata hai. <br>_(Comment LINEAGE, and know where your number comes from.)_ | Comment LINEAGE | B to camera |

Caption:

```
Someone asks where the revenue number on a report comes from, and nobody can answer.

Lineage by Noesis traces both directions. Downstream shows what breaks if you change something. Upstream shows where the data comes from, column by column, through views and stored procedures.

noesis-lineage impact -i sales.json Sales.SalesOrderHeader -c TotalDue -d both --max-depth 3

Free and open source, for SQL Server and PostgreSQL. Comment LINEAGE and we'll DM you the repo.

#sqlserver #postgresql #datalineage
```

## 2026-12-17 09:30 · The plan warns before it drops
- Product: gitql · keyword: GITQL · ~20s spoken · hook #3 Nobody Tells You
- Set-up: B on camera, A off camera. Screen-record gitql plan output with a destructive-step warning, then gitql apply --dry-run.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Ek DROP COLUMN. Kisi ne warn kiya? <br>_(1 DROP COLUMN. Did anyone warn you?)_ | 1 DROP COLUMN. Warned? | B to camera |
| 2 | A | Aksar line 40 pe, jo kisi ne padhi nahi. <br>_(Usually it's line 40 of a script nobody read.)_ | Line 40. Unread. | A, off camera |
| 3 | B | gitql plan migration ko dependency order mein likhta hai. <br>_(gitql plan writes the migration in dependency order.)_ | Dependency-ordered plan | Screen: gitql plan --out |
| 4 | B | Destructive steps chalne se pehle warning milti hai. <br>_(Destructive steps get a warning before they run.)_ | Warning before it drops | Screen: the warning |
| 5 | B | Phir gitql apply --dry-run, kuch bhi execute hone se pehle. <br>_(Then gitql apply --dry-run, before anything executes.)_ | Dry run first | Screen: apply --dry-run |
| 6 | A | Toh drop jaan-boojh ke hota hai, ya hota hi nahi. <br>_(So the drop happens on purpose, or not at all.)_ | On purpose, or not at all | A steps in |
| 7 | B | Agle DROP COLUMN se pehle GITQL comment karo. <br>_(Comment GITQL before the next DROP COLUMN.)_ | Comment GITQL | B to camera |

Caption:

```
One DROP COLUMN, on line 40 of a migration script nobody read closely.

gitql plan writes the migration for you in dependency order and flags destructive steps with a warning. Then gitql apply --dry-run shows what would run before anything executes. Nothing touches the database until you run gitql apply on a plan you reviewed.

GitQL by Noesis is in beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

#postgresql #database #devops
```

## 2026-12-17 13:30 · Stop exporting the Monday dashboard
- Product: embed · keyword: EMBED · ~14s spoken · hook #2 Negative Command
- Set-up: A on camera with a spreadsheet open, looking tired. Screen-record the schedule settings in Embed.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Har Monday 20 log ye dashboard chahte hain. <br>_(20 people want this dashboard every Monday.)_ | 20 people. Every Monday. | A, sighing at a spreadsheet |
| 2 | B | Toh aap har Monday export karte ho. <br>_(So you export it, every single Monday.)_ | Export. Again. | B to camera |
| 3 | B | Embed schedule pe email se dashboards bhejta hai. <br>_(Embed sends dashboards by email on a schedule.)_ | Scheduled email reports | Screen: schedule settings |
| 4 | A | 20 recipients tak, aur har delivery log hoti hai. <br>_(Up to 20 recipients, and every delivery is logged.)_ | Up to 20 · every send logged | Screen: delivery log |
| 5 | B | EMBED comment karo, aur har Monday export karna band karo. <br>_(Comment EMBED, and stop exporting it every Monday.)_ | Comment EMBED | A closes the laptop |

Caption:

```
Twenty people want the same dashboard every Monday, so someone exports it every Monday.

Embed by Noesis sends dashboards by email on a schedule, to up to 20 recipients, and logs every delivery.

The same dashboards live inside your product for your customers, with the tenant filter enforced on our server.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-18 09:30 · What broke, and who changed it?
- Product: studio · keyword: none · ~18s spoken · hook #21 Mid-Sentence Start
- Set-up: Both on camera. A asks, B answers the first half, A the second. Screen-record lineage impact, then gitql log.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Ek table badli. Kya toota? <br>_(You changed 1 table. What broke?)_ | What broke? What changed? | Both in frame |
| 2 | B | Kya tootega, ye dependency ka sawaal hai. Woh Lineage hai. <br>_(What breaks is a dependency question. That's Lineage.)_ | Depends on it? Lineage | Screen: impact -d down |
| 3 | B | Us table ko padhne wala har view aur proc. <br>_(It shows every view and proc that reads that table.)_ | Every reader, listed | Screen: the map |
| 4 | A | Kya badla, kisne badla? Woh GitQL hai. <br>_(What changed, and who, is a history question. That's GitQL.)_ | Who changed it? GitQL | Screen: gitql log |
| 5 | A | Har schema change ek commit hai, blame ke saath. <br>_(Every schema change is a commit, with blame.)_ | Commits + blame | Screen: gitql blame |
| 6 | B | Table phir bhi badlo. LINEAGE ya GITQL comment karo. <br>_(Change the table anyway. Comment LINEAGE or GITQL.)_ | Comment LINEAGE or GITQL | Both in frame |

Caption:

```
You changed one table. Two questions follow: what broke, and what exactly changed?

What breaks is a dependency question. Lineage by Noesis shows every view, function and procedure that reads or writes that table.

What changed, and who changed it, is a history question. GitQL by Noesis keeps every schema change as a commit, so gitql log and gitql blame answer it.

Lineage is free and open source. GitQL is in beta. Comment LINEAGE or GITQL and we'll DM you the link.

#database #sqlserver #postgresql
```

## 2026-12-18 13:30 · One binary. No Oracle client.
- Product: gitql · keyword: GITQL · ~14s spoken · hook #13 Before And After, On Screen
- Set-up: B on camera holding a laptop. Screen-record downloading and running the single gitql binary.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | Oracle client nahi. ODBC nahi. Bas 1 binary. <br>_(No Oracle client. No ODBC. 1 binary.)_ | 1 binary. Nothing else. | B to camera |
| 2 | A | Matlab pehle drivers install nahi karne? <br>_(So I don't install drivers first?)_ | No drivers? | A, surprised |
| 3 | B | GitQL Windows, macOS aur Linux ke liye ek static binary hai. <br>_(GitQL is one static binary for Windows, macOS and Linux.)_ | Windows · macOS · Linux | Screen: the download |
| 4 | B | Postgres, MySQL, SQL Server aur Oracle pe same commands. <br>_(Same commands on Postgres, MySQL, SQL Server and Oracle.)_ | 4 engines, same commands | Screen: gitql target add |
| 5 | A | GITQL comment karo. 1 binary, aur aap andar. <br>_(Comment GITQL. 1 binary, and you're in.)_ | Comment GITQL | A to camera |

Caption:

```
No Oracle Instant Client. No ODBC runtime. One binary.

GitQL by Noesis ships as a single static binary for Windows, macOS and Linux, with the same commands on PostgreSQL, MySQL, SQL Server and Oracle.

It's in beta, and free during the beta. Comment GITQL and we'll DM you the waitlist.

#postgresql #database #devops
```

## 2026-12-19 09:30 · A dashboard tool shouldn't change 1 row
- Product: embed · keyword: EMBED · ~14s spoken · hook #2 Negative Command
- Set-up: A on camera. Screen-record the datasource screen showing a read-only user, and the query timeout setting.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Dashboard tool 1 row bhi na badle. <br>_(Your dashboard tool shouldn't change 1 row.)_ | Shouldn't change 1 row | A to camera |
| 2 | B | Embed default mein read-only user se connect karta hai. <br>_(Embed connects with a read-only user by default.)_ | Read-only user | Screen: datasource screen |
| 3 | B | Queries pe timeouts aur row caps hote hain. <br>_(Queries have timeouts and row caps.)_ | Timeouts + row caps | Screen: settings |
| 4 | A | Write-capable login pe bhi kuch persist nahi hota. <br>_(Even a write-capable login runs in a transaction that can't persist.)_ | Writes never persist | A to camera |
| 5 | B | EMBED comment karo. Ek row bhi nahi badlegi. <br>_(Comment EMBED. Not 1 row changes.)_ | Comment EMBED | B to camera |

Caption:

```
A dashboard tool shouldn't be able to change a single row in your database.

Embed by Noesis connects with a read-only user by default, with statement timeouts and row caps on every query. If an admin explicitly accepts a write-capable login, queries still run in a transaction that can't persist.

Datasource credentials are encrypted and every workspace keeps an audit log.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```

## 2026-12-19 13:30 · 3 things we will never ask for
- Product: studio · keyword: none · ~22s spoken · hook #12 The Objection
- Set-up: Both on camera, side by side. Count on fingers. No screen recording needed.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | 3 cheezein jo hum kabhi nahi maangenge. <br>_(3 things we will never ask for.)_ | 3 things we never ask for | Both in frame |
| 2 | B | 1. Aapke SQL Server pe sa. <br>_(1. sa on your SQL Server.)_ | 1. sa | B, one finger |
| 3 | B | Lineage ko bas VIEW DEFINITION chahiye. <br>_(Lineage needs VIEW DEFINITION. That's it.)_ | VIEW DEFINITION only | B to camera |
| 4 | A | 2. Aapka schema hamare servers pe. <br>_(2. Your schema on our servers.)_ | 2. Your schema | A, two fingers |
| 5 | A | GitQL ki history aapke apne Git repo mein rehti hai. <br>_(GitQL history lives in your own Git repo.)_ | History stays in your Git | A to camera |
| 6 | B | 3. Browser se tenant ID. <br>_(3. A tenant ID from the browser.)_ | 3. Tenant ID from the browser | B, three fingers |
| 7 | B | Embed use sirf signed token se leta hai. <br>_(Embed takes it only from a signed token.)_ | Signed token only | B to camera |
| 8 | A | Jo tool chahiye comment karo. Teeno ke links hain. <br>_(Comment the tool you want. All 3 are linked.)_ | Comment the name | Both in frame |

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
- Product: lineage · keyword: LINEAGE · ~18s spoken · hook #5 Time Collapse
- Set-up: B on camera with a coffee, Sunday-morning feel. Screen-record a scan, render and the map, on a demo database.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | B | 1 database inherit kiya? Ye raha pehla ghanta. <br>_(You inherited 1 database. Here's the first hour.)_ | Inherited 1 database | B to camera, coffee |
| 2 | B | Minute 1: read-only login se scan karo. <br>_(Minute 1: scan it with a read-only login.)_ | Min 1: read-only scan | Screen: uvx noesis-lineage scan |
| 3 | A | Minute 5: map render karo. Ek HTML file. <br>_(Minute 5: render the map. One HTML file.)_ | Min 5: render the map | Screen: render command |
| 4 | A | Phir woh objects dhoondo jin pe sab depend karta hai. <br>_(Then find the objects everything depends on.)_ | What everything depends on | Screen: map, biggest node |
| 5 | B | Jo parse fail hua, wahan pehle dekho. <br>_(Check what failed to parse. That's where to look first.)_ | Read the failures first | Screen: parse status |
| 6 | A | LINEAGE comment karo. Pehla ghanta kaam ka banao. <br>_(Comment LINEAGE. Make your first hour count.)_ | Comment LINEAGE | A to camera |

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
- Product: embed · keyword: EMBED · ~16s spoken · hook #2 Negative Command
- Set-up: A on camera at the laptop with Claude Code open. Screen-record the agent using the Embed skill on a demo app.

| # | Who | Say (Hinglish) | On screen | Shot |
|---|---|---|---|---|
| 1 | A | Token route haath se mat likho. Agent likhega. <br>_(Stop hand-writing token routes. Your agent can.)_ | Stop hand-writing token routes | A to camera |
| 2 | B | Embed ka Claude skill aur MCP server hai. <br>_(Embed has a Claude skill and an MCP server.)_ | Claude skill + MCP server | Screen: Claude Code |
| 3 | A | Ye token route aur client component likhta hai. <br>_(It writes the token route and the client component.)_ | Token route + component | Screen: the generated route |
| 4 | B | Short-lived test tokens banata hai aur go-live checklist chalata hai. <br>_(It mints short-lived test tokens and runs the go-live checklist.)_ | Test tokens + go-live checks | Screen: checklist output |
| 5 | A | EMBED comment karo. Token route agent ko likhne do. <br>_(Comment EMBED. Let your agent write the token route.)_ | Comment EMBED | A to camera |

Caption:

```
Stop hand-writing the token route for your embedded dashboards. Your coding agent can do it.

Embed by Noesis ships a Claude skill and an MCP server. Claude Code can write the server-side token route and the client component, mint short-lived test tokens and run the go-live checklist with you.

The tenant still comes only from the signed token your server mints, and the filter is injected on our server.

Comment EMBED and we'll DM you the link to start free.

#saas #embeddedanalytics #buildinpublic
```
