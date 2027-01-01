"""Founder on-camera reels, 2026-12-11 to 2026-12-14. Core products only: Lineage, Embed, GitQL.

A and B are the two co-founders. Swap who says what if it suits you; keep one person per beat.
Each beat: (speaker, spoken line, on-screen text, shot).
"""

TAGS_LINEAGE = "#sqlserver #postgresql #datalineage"
TAGS_GITQL = "#postgresql #database #devops"
TAGS_EMBED = "#saas #embeddedanalytics #buildinpublic"

SHOOT = [
    # ---------------- Fri 12-11
    dict(id="f1", day="2026-12-11", time="09:30", prod="studio", title="Meet the founders",
         length=28, keyword=None, hook_formula="#24 The Reveal", hook_score=80.8,
         setup="Both on camera, side by side, at your desk. Phone at eye level, 0.5 m away. Natural light from a window in front of you.",
         beats=[
             ("A", "Two founders. We cut Noesis to three tools.", "2 founders. 3 tools.", "Both in frame, A talks"),
             ("B", "All three work on the databases you already run.", "For the databases you already run", "Cut to B, tighter"),
             ("A", "Lineage maps what reads and writes every table.", "Lineage · free, open source", "A, then screen: the lineage map"),
             ("A", "SQL Server and Postgres. Free and open source.", "SQL Server + PostgreSQL", "Screen: map, click a table"),
             ("B", "Embed puts dashboards inside your SaaS.", "Embed · dashboards in your SaaS", "B, then screen: a dashboard"),
             ("B", "Each customer sees only their own data.", "Each customer sees only theirs", "Screen: two tenants side by side"),
             ("A", "GitQL is Git for your schema. Branch, diff, merge.", "GitQL · Git for your schema", "A, then screen: gitql diff"),
             ("A", "That one's in beta, and free while it is.", "Beta · free", "A to camera"),
             ("B", "One tool a day, on real screens. Follow the founders.", "Follow for the demos", "Both in frame"),
         ],
         caption="""We're the two founders of Noesis, and we've cut it down to three tools for the databases your team already runs.

Lineage by Noesis maps what reads and writes every table, view and stored procedure, on SQL Server and PostgreSQL. Free and open source.

Embed by Noesis puts customer-facing dashboards inside your SaaS, with the tenant filter enforced on the server.

GitQL by Noesis is Git-style version control for your schema: branch, diff, merge, then a reviewed migration plan. It's in beta.

Follow along this week for the demos.

#database #saas #buildinpublic"""),
    dict(id="f2", day="2026-12-11", time="13:30", prod="lineage", title="400 procs, can't drop one table",
         length=26, keyword="LINEAGE", hook_formula="#3 Nobody Tells You", hook_score=81.4,
         setup="A on camera with the laptop visible. Screen-record the terminal and the map separately.",
         beats=[
             ("A", "400 procs, and you can't drop one table.", "400 procs. Can't drop 1 table.", "A to camera, laptop behind"),
             ("A", "Because nobody knows what still reads it.", "Nobody knows what reads it", "Push in"),
             ("B", "So run one Lineage scan.", "1 read-only scan", "Screen: uvx noesis-lineage scan ..."),
             ("B", "It reads the catalog. Never your data.", "Catalog only. Never data.", "B to camera"),
             ("B", "Then ask for the impact on that one table.", "impact -d down", "Screen: noesis-lineage impact ... -d down"),
             ("B", "Every downstream proc and view, in one list.", "Every downstream object", "Screen: the impact list"),
             ("A", "Or open the map and click the table.", "Click the table", "Screen: map, click a table"),
             ("A", "Empty list? Drop it.", "Empty list? Drop it.", "A to camera"),
             ("A", "Not empty? Now you know who to ask.", "Not empty? Ask them.", "A to camera"),
             ("B", "Comment LINEAGE, and go drop that table.", "Comment LINEAGE", "B to camera"),
         ],
         broll="reels/2026-12-11_2130_f3.mp4",
         caption="""Hundreds of stored procedures, and you still can't drop one table, because nobody knows what reads it.

Lineage by Noesis scans your SQL Server or PostgreSQL catalog read-only. Then noesis-lineage impact -d down lists everything downstream of that table: the procs, views and functions that read or write it.

Empty list? Drop it. Not empty? Now you know who to ask first.

Free and open source, Apache-2.0. Install with uvx noesis-lineage.

Comment LINEAGE and we'll DM you the repo.

""" + TAGS_LINEAGE),
    dict(id="f3", day="2026-12-11", time="21:30", prod="gitql", title="Who dropped that column?",
         length=26, keyword="GITQL", hook_formula="#21 Mid-Sentence Start", hook_score=62.6,
         setup="B on camera, A off camera asking the question. Screen-record the terminal.",
         beats=[
             ("B", "A column vanished from production. Who dropped it?", "1 column gone. Who?", "B to camera, serious"),
             ("A", "Your code has git blame. Why doesn't your schema?", "Code has git blame", "A from off camera, cut to B"),
             ("B", "In GitQL, every schema change is a commit.", "Schema changes = commits", "Screen: gitql commit -m"),
             ("B", "Each one has an author and a message.", "Author + message", "Screen: commit detail"),
             ("B", "gitql log and gitql blame show who changed what.", "gitql log · gitql blame", "Screen: gitql log"),
             ("A", "And when someone edits production by hand?", "Edited by hand?", "A, off camera"),
             ("B", "gitql drift compares live with what you committed.", "gitql drift", "Screen: gitql drift"),
             ("B", "Postgres, MySQL, SQL Server and Oracle.", "4 engines", "B to camera"),
             ("A", "It's in beta. Comment GITQL before another column goes.", "Comment GITQL", "A to camera"),
         ],
         caption="""A column disappears from production, and nobody can say who dropped it.

Your code has git blame. GitQL by Noesis gives your schema the same thing. Every change is a commit with an author and a message, so gitql log and gitql blame tell you who changed what.

Changes made by hand, outside GitQL, show up with gitql drift: it compares the live database with what you committed.

PostgreSQL, MySQL, SQL Server and Oracle. In beta and free while it is.

Comment GITQL and we'll DM you the beta waitlist.

""" + TAGS_GITQL),
    # ---------------- Sat 12-12 (R2 automatic 18:30)
    dict(id="s1", day="2026-12-12", time="09:30", prod="embed", title="Ten lakh, not one million",
         length=20, keyword="EMBED", hook_formula="#13 Before And After, On Screen", hook_score=84.4,
         setup="A on camera holding a phone with a dashboard on it. Screen-record the Embed number format setting.",
         beats=[
             ("A", "Ten lakh, not one million. Users notice.", "10,00,000 ≠ 1,000,000", "A to camera, holds up phone"),
             ("B", "Selling to India? Western commas look like a bug.", "Looks like a bug", "B to camera"),
             ("A", "Embed formats lakh and crore out of the box.", "Lakh and crore, built in", "Screen: same number, both formats"),
             ("B", "Inside your own product, in your own theme.", "In your product, your theme", "Screen: dashboard in an app"),
             ("A", "It connects read-only to Postgres, MySQL and four more.", "Read-only connectors", "Screen: datasource list"),
             ("B", "There's a free development workspace to try it.", "Free dev workspace", "B to camera"),
             ("A", "Comment EMBED. Your users will notice.", "Comment EMBED", "A to camera"),
         ],
         broll="reels/2026-12-12_1330_s2.mp4",
         caption="""Ten lakh, not one million. If your customers are in India, international number formatting reads like a bug.

Embed by Noesis formats lakh and crore out of the box, inside the dashboards you embed in your own SaaS, themed to match your product.

There's a free development workspace, then INR plans paid by UPI.

Comment EMBED and we'll DM you the link.

""" + TAGS_EMBED),
    dict(id="s2", day="2026-12-12", time="13:30", prod="gitql", title="\"We already use Flyway.\"",
         length=22, keyword="GITQL", hook_formula="#12 The Objection", hook_score=83.0,
         setup="Two-person exchange. A plays the sceptic, B answers. Cut between you on every line.",
         beats=[
             ("A", "\"We already use Flyway.\" Fine. Watch this.", "\"We already use Flyway.\"", "A, arms crossed"),
             ("B", "Flyway runs migration scripts that you write.", "Flyway: scripts you write", "B to camera"),
             ("B", "GitQL tracks the schema itself.", "GitQL: tracks the schema", "Screen: gitql snapshot"),
             ("B", "Every table, view and procedure, snapshotted.", "Tables · views · procs", "Screen: snapshot output"),
             ("A", "So I diff objects, not lines?", "Diff objects, not lines", "A, curious"),
             ("B", "Yes. Branch and merge them like code.", "Branch · merge", "Screen: gitql diff"),
             ("B", "Then it writes the migration plan for you.", "It writes the plan", "Screen: gitql plan --out"),
             ("B", "Nothing runs until you apply a plan you reviewed.", "You review. Then apply.", "Screen: gitql apply --dry-run"),
             ("A", "Okay. Keep Flyway. Try GitQL. Comment GITQL.", "Comment GITQL", "A, nods"),
         ],
         caption="""\"We already use Flyway.\" Fair. Here's the difference.

Flyway and Liquibase run an ordered list of migration scripts that you write. GitQL by Noesis tracks the schema itself: it snapshots your tables, views and procedures, diffs and merges them like code, and then generates the migration plan for you.

Nothing runs against your database until you run gitql apply on a plan you've reviewed.

In beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

""" + TAGS_GITQL),
    # ---------------- Sun 12-13
    dict(id="u1", day="2026-12-13", time="09:30", prod="lineage", title="Lineage now maps PostgreSQL",
         length=24, keyword="LINEAGE", hook_formula="#3 Nobody Tells You", hook_score=80.0,
         setup="B on camera. Screen-record one scan against a Postgres dev database you own (never a customer one).",
         beats=[
             ("B", "Who calls this Postgres function? Nobody knows.", "Who calls this function?", "B to camera"),
             ("A", "Lineage scans PostgreSQL now, not just SQL Server.", "Now on PostgreSQL", "A to camera"),
             ("B", "It's on PyPI, so uvx runs it with no install.", "uvx noesis-lineage", "Screen: uvx noesis-lineage --help"),
             ("B", "Point it at your database. The session is read-only.", "Read-only session", "Screen: scan --dialect postgres ..."),
             ("A", "You get every function, view and table.", "Every function, view, table", "Screen: the map"),
             ("A", "And what each one reads, writes and calls.", "Reads · writes · calls", "Screen: click a function"),
             ("B", "Render it to one HTML file. It works offline.", "1 offline HTML file", "Screen: render command"),
             ("A", "Comment LINEAGE. Then go refactor that function.", "Comment LINEAGE", "A to camera"),
         ],
         caption="""You can't safely refactor a Postgres function when nobody knows what calls it.

Lineage by Noesis now scans PostgreSQL as well as SQL Server. It's on PyPI, so this runs it with nothing to install:

uvx noesis-lineage scan --dialect postgres --server db.internal --database app --user readonly -o app.json

The session runs as READ ONLY. You get every table, view and function, and what each one reads, writes and calls. Render it to one offline HTML file.

Free and open source. Comment LINEAGE and we'll DM you the repo.

""" + TAGS_LINEAGE),
    dict(id="u2", day="2026-12-13", time="13:30", prod="embed", title="The tenant ID belongs on the server",
         length=25, keyword="EMBED", hook_formula="#2 Negative Command", hook_score=50.7,
         setup="A on camera, B at a whiteboard or holding a sheet of paper with 'tenant_id' on it.",
         beats=[
             ("A", "1 edited request leaks another customer's data.", "1 edited request", "A to camera"),
             ("B", "That happens when the tenant ID comes from the browser.", "Tenant ID from the browser ✗", "B holds the paper, crosses it out"),
             ("A", "In Embed, your server mints a short-lived signed token.", "Your server signs a token", "Screen: token route code"),
             ("B", "The tenant comes only from that token.", "Tenant = token only", "B to camera"),
             ("B", "And we add the filter on our server, every query.", "Filter added server-side", "Screen: query with tenant filter"),
             ("A", "Every embeddable dataset must name its tenant column.", "Tenant column required", "Screen: dataset settings"),
             ("A", "Edit the request all you like. The token decides.", "The token decides", "A to camera"),
             ("B", "Comment EMBED, before 1 edited request does damage.", "Comment EMBED", "B to camera"),
         ],
         caption="""If the tenant ID comes from the browser, one edited request is all it takes for a customer to see someone else's data.

In Embed by Noesis, your server mints a short-lived signed token from its own session. The tenant filter comes only from that verified token and is injected on our server, on every query. Every embeddable dataset has to declare its tenant column.

Comment EMBED and we'll DM you the link to start free.

""" + TAGS_EMBED),
    dict(id="u3", day="2026-12-13", time="21:30", prod="gitql", title="Production stopped matching",
         length=22, keyword="GITQL", hook_formula="#3 Nobody Tells You", hook_score=87.0,
         setup="B on camera, late-evening lamp light. Screen-record gitql drift in a CI log or terminal.",
         beats=[
             ("B", "Production doesn't match your migrations. Nobody noticed.", "Nobody noticed", "B to camera"),
             ("A", "Someone added an index by hand.", "1 index, by hand", "A to camera"),
             ("A", "Someone hotfixed a proc at 2am.", "1 proc, hotfixed", "A, shrug"),
             ("B", "gitql drift compares the live database with your commits.", "gitql drift", "Screen: drift output"),
             ("B", "It lists every object that differs.", "Every difference, listed", "Screen: drift detail"),
             ("B", "Put it in CI, and the pipeline fails on drift.", "Fails the pipeline", "Screen: CI step"),
             ("A", "So production matches again, and somebody noticed.", "Somebody noticed", "A to camera"),
             ("B", "Make production match. Comment GITQL for the beta.", "Comment GITQL", "B to camera"),
         ],
         caption="""Production stopped matching your migrations months ago. An index added by hand, a hotfixed proc, and nobody noticed.

gitql drift compares a live database with the schema you committed to Git. Run it in CI and the pipeline fails when they differ, so drift gets caught the day it happens.

GitQL by Noesis is in beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

""" + TAGS_GITQL),
    # ---------------- Mon 12-14 (R3 automatic 19:30)
    dict(id="m1", day="2026-12-14", time="09:30", prod="lineage", title="Give your AI agent the map",
         length=20, keyword="LINEAGE", hook_formula="#3 Nobody Tells You", hook_score=52.2,
         setup="A on camera, laptop open with Claude Code. Screen-record an agent calling a lineage tool on a demo lineage.json.",
         beats=[
             ("A", "Your agent can't see these 3 procs.", "Your agent can't see them", "A to camera"),
             ("B", "So it writes a migration that breaks all 3.", "Breaks all 3", "B to camera"),
             ("A", "Lineage has an MCP server for Claude Code.", "Lineage MCP server", "Screen: claude mcp add"),
             ("A", "Your agent asks for the impact before it writes.", "Impact first, then code", "Screen: agent calls lineage_impact"),
             ("B", "It runs locally and uploads nothing.", "Local. Uploads nothing.", "B to camera"),
             ("B", "There's no share tool in it at all.", "No share tool", "Screen: tool list"),
             ("A", "Comment LINEAGE, so your agent can see them.", "Comment LINEAGE", "A to camera"),
         ],
         caption="""Your AI agent doesn't know what reads that table, so it writes a migration that breaks procs it never saw.

Lineage by Noesis ships an MCP server. Claude Code and other agents can summarise your lineage.json, find objects and trace the downstream impact of a table or column before they change anything.

It runs locally over stdio and uploads nothing. There's no share tool, and database passwords never pass through the model.

Comment LINEAGE and we'll DM you the repo.

""" + TAGS_LINEAGE),
    dict(id="m2", day="2026-12-14", time="13:30", prod="studio", title="Which one should you try first?",
         length=18, keyword=None, hook_formula="#16 The Verbatim Question", hook_score=100.0,
         setup="Both on camera. A asks, B answers fast. Three quick cuts, one per product.",
         beats=[
             ("A", "Which tool first? Depends on 1 question.", "Which one first?", "Both in frame"),
             ("B", "Scared to change your database? Start with Lineage.", "Scared to change it? Lineage", "B, point at camera"),
             ("B", "Customers asking for dashboards? Embed.", "Customers want dashboards? Embed", "Cut"),
             ("B", "Schema changes going out by hand? GitQL.", "Hand-run migrations? GitQL", "Cut"),
             ("A", "Two are live today. GitQL is in beta.", "2 live · 1 beta", "A to camera"),
             ("A", "Comment the name of the one you need.", "Comment the name", "A to camera"),
             ("B", "We'll DM you the link. Which one first?", "Which one first?", "Both in frame"),
         ],
         caption="""Which Noesis tool should you try first? It depends on one question.

Scared to change your database because nobody knows what depends on what? Start with Lineage.
Customers asking for dashboards inside your product? Embed.
Schema changes still going out as hand-written scripts? GitQL.

Comment LINEAGE, EMBED or GITQL and we'll DM you the right link.

#database #saas #devtools"""),
]

# ================= Week 2: Tue 2026-12-15 to Sun 2026-12-20 (drafts)
SHOOT += [
    # ---------------- Tue 12-15
    dict(id="t1", day="2026-12-15", time="09:30", prod="lineage", title="Who gets the discount? The proc knows",
         length=20, keyword="LINEAGE", hook_formula="#3 Nobody Tells You", hook_score=81.4,
         setup="A on camera, B off camera. Screen-record the procedure panel in the Lineage viewer on a demo database.",
         beats=[
             ("A", "Who gets the discount? Only the proc knows.", "Who gets the discount?", "A to camera, holds up a printout"),
             ("B", "So where is the rule?", "Where's the rule?", "B, off camera"),
             ("A", "Buried in a WHERE, a JOIN and a HAVING.", "WHERE · JOIN · HAVING", "Screen: the proc's SQL, scrolling"),
             ("A", "Lineage pulls those out for every procedure.", "Rules, per procedure", "Screen: click the proc in the map"),
             ("B", "Filters, joins and aggregations, listed in plain view.", "Filters · joins · aggregations", "Screen: the business-rules panel"),
             ("A", "It's not documentation. It's what you read when there isn't any.", "When there are no docs", "A to camera"),
             ("B", "Comment LINEAGE. Find out who gets the discount.", "Comment LINEAGE", "B steps into frame"),
         ],
         caption="""Nobody wrote down who gets the discount. The stored procedure knows, and the rule is buried in a WHERE, a JOIN and a HAVING.

Lineage by Noesis pulls the business rules out of every procedure it scans: the filters, the joins and the aggregations, next to the tables it reads and writes.

It's not a replacement for documentation. It's what you read when there isn't any.

SQL Server and PostgreSQL. Free and open source. Comment LINEAGE and we'll DM you the repo.

""" + TAGS_LINEAGE),
    dict(id="t2", day="2026-12-15", time="13:30", prod="gitql", title="Formatting isn't a schema change",
         length=18, keyword="GITQL", hook_formula="#13 Before And After, On Screen", hook_score=54.8,
         setup="B on camera at the laptop. Screen-record a line diff in Git, then gitql diff on the same change.",
         beats=[
             ("B", "You reformatted 1 view. The diff lit up.", "1 view. 200 red lines.", "B to camera, laptop turned to lens"),
             ("A", "So did anything actually change?", "Did anything change?", "A, leaning in"),
             ("B", "A text diff can't tell you. It compares lines.", "Text diffs compare lines", "Screen: noisy git diff"),
             ("B", "gitql diff compares objects. Tables, columns, indexes, views.", "GitQL compares objects", "Screen: gitql diff"),
             ("B", "Formatting doesn't show up. Real changes do.", "Only real changes", "Screen: the one real change"),
             ("A", "Same view, one real change.", "1 real change", "A to camera"),
             ("B", "Comment GITQL, and reformat that view in peace.", "Comment GITQL", "B to camera"),
         ],
         caption="""You reformatted one view and the text diff lit up from top to bottom. Did anything actually change?

A line diff can't tell you. GitQL by Noesis compares schema objects instead: tables, columns, indexes, views and procedures. Formatting changes don't show up as noise, so the one real change is the only thing left to review.

The red-lines count on screen is an example, not a measured number.

In beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

""" + TAGS_GITQL),
    # ---------------- Wed 12-16 (C2 automatic 19:30)
    dict(id="w1", day="2026-12-16", time="09:30", prod="embed", title="Don't spend months on customer dashboards",
         length=21, keyword="EMBED", hook_formula="#1 Cost Confession", hook_score=77.8,
         setup="Both on camera. A plays the dev with a long to-do list on a sticky note, B answers. Screen-record the dashboard editor.",
         beats=[
             ("A", "You don't have months to build customer dashboards.", "No months to spare", "A, holding a long sticky note"),
             ("B", "And your customers still want them inside your app.", "Inside your app", "B to camera"),
             ("B", "With Embed, you connect your database read-only.", "1 read-only connection", "Screen: add a datasource"),
             ("B", "Define a dataset with a tenant column.", "Dataset + tenant column", "Screen: dataset settings"),
             ("A", "Then build the dashboard, or describe it and edit the draft.", "Build it, or describe it", "Screen: visual editor"),
             ("B", "Drop in the React component or the web component.", "React or web component", "Screen: the SDK snippet"),
             ("A", "Comment EMBED, and skip the months.", "Comment EMBED", "A crumples the sticky note"),
         ],
         caption="""Your customers want dashboards inside the software they pay for. You don't have months to build them.

With Embed by Noesis you connect PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake or ClickHouse with a read-only user, define datasets with a tenant column, and build dashboards in a visual editor, or describe one and edit the AI draft.

Then drop in the React component or the web component. Each customer sees only their own data, enforced on every query.

There's a free development workspace. Comment EMBED and we'll DM you the link.

""" + TAGS_EMBED),
    dict(id="w2", day="2026-12-16", time="13:30", prod="lineage", title="Where does this number come from?",
         length=18, keyword="LINEAGE", hook_formula="#16 The Verbatim Question", hook_score=84.4,
         setup="A on camera pointing at a report on a second screen. Screen-record an upstream impact query.",
         beats=[
             ("A", "Where does your revenue number come from?", "Where does this come from?", "A points at a report"),
             ("B", "Most people only trace downstream. What breaks.", "Downstream: what breaks", "B to camera"),
             ("B", "Lineage traces upstream too. Where the data comes from.", "Upstream: where it's from", "Screen: impact -d up"),
             ("A", "Down to the column, through views and procs.", "Column by column", "Screen: impact -c ... -d both"),
             ("A", "Every hop, with the object that writes it.", "Every hop listed", "Screen: the path in the map"),
             ("B", "Comment LINEAGE, and know where your number comes from.", "Comment LINEAGE", "B to camera"),
         ],
         caption="""Someone asks where the revenue number on a report comes from, and nobody can answer.

Lineage by Noesis traces both directions. Downstream shows what breaks if you change something. Upstream shows where the data comes from, column by column, through views and stored procedures.

noesis-lineage impact -i sales.json Sales.SalesOrderHeader -c TotalDue -d both --max-depth 3

Free and open source, for SQL Server and PostgreSQL. Comment LINEAGE and we'll DM you the repo.

""" + TAGS_LINEAGE),
    # ---------------- Thu 12-17
    dict(id="h1", day="2026-12-17", time="09:30", prod="gitql", title="The plan warns before it drops",
         length=20, keyword="GITQL", hook_formula="#3 Nobody Tells You", hook_score=58.4,
         setup="B on camera, A off camera. Screen-record gitql plan output with a destructive-step warning, then gitql apply --dry-run.",
         beats=[
             ("B", "1 DROP COLUMN. Did anyone warn you?", "1 DROP COLUMN. Warned?", "B to camera"),
             ("A", "Usually it's line 40 of a script nobody read.", "Line 40. Unread.", "A, off camera"),
             ("B", "gitql plan writes the migration in dependency order.", "Dependency-ordered plan", "Screen: gitql plan --out"),
             ("B", "Destructive steps get a warning before they run.", "Warning before it drops", "Screen: the warning"),
             ("B", "Then gitql apply --dry-run, before anything executes.", "Dry run first", "Screen: apply --dry-run"),
             ("A", "So the drop happens on purpose, or not at all.", "On purpose, or not at all", "A steps in"),
             ("B", "Comment GITQL before the next DROP COLUMN.", "Comment GITQL", "B to camera"),
         ],
         caption="""One DROP COLUMN, on line 40 of a migration script nobody read closely.

gitql plan writes the migration for you in dependency order and flags destructive steps with a warning. Then gitql apply --dry-run shows what would run before anything executes. Nothing touches the database until you run gitql apply on a plan you reviewed.

GitQL by Noesis is in beta on PostgreSQL, MySQL, SQL Server and Oracle. Comment GITQL and we'll DM you the beta waitlist.

""" + TAGS_GITQL),
    dict(id="h2", day="2026-12-17", time="13:30", prod="embed", title="Stop exporting the Monday dashboard",
         length=14, keyword="EMBED", hook_formula="#2 Negative Command", hook_score=61.2,
         setup="A on camera with a spreadsheet open, looking tired. Screen-record the schedule settings in Embed.",
         beats=[
             ("A", "20 people want this dashboard every Monday.", "20 people. Every Monday.", "A, sighing at a spreadsheet"),
             ("B", "So you export it, every single Monday.", "Export. Again.", "B to camera"),
             ("B", "Embed sends dashboards by email on a schedule.", "Scheduled email reports", "Screen: schedule settings"),
             ("A", "Up to 20 recipients, and every delivery is logged.", "Up to 20 · every send logged", "Screen: delivery log"),
             ("B", "Comment EMBED, and stop exporting it every Monday.", "Comment EMBED", "A closes the laptop"),
         ],
         caption="""Twenty people want the same dashboard every Monday, so someone exports it every Monday.

Embed by Noesis sends dashboards by email on a schedule, to up to 20 recipients, and logs every delivery.

The same dashboards live inside your product for your customers, with the tenant filter enforced on our server.

Comment EMBED and we'll DM you the link to start free.

""" + TAGS_EMBED),
    # ---------------- Fri 12-18 (R4 automatic 19:30)
    dict(id="r1", day="2026-12-18", time="09:30", prod="studio", title="What broke, and who changed it?",
         length=18, keyword=None, hook_formula="#21 Mid-Sentence Start", hook_score=80.8,
         setup="Both on camera. A asks, B answers the first half, A the second. Screen-record lineage impact, then gitql log.",
         beats=[
             ("A", "You changed 1 table. What broke?", "What broke? What changed?", "Both in frame"),
             ("B", "What breaks is a dependency question. That's Lineage.", "Depends on it? Lineage", "Screen: impact -d down"),
             ("B", "It shows every view and proc that reads that table.", "Every reader, listed", "Screen: the map"),
             ("A", "What changed, and who, is a history question. That's GitQL.", "Who changed it? GitQL", "Screen: gitql log"),
             ("A", "Every schema change is a commit, with blame.", "Commits + blame", "Screen: gitql blame"),
             ("B", "Change the table anyway. Comment LINEAGE or GITQL.", "Comment LINEAGE or GITQL", "Both in frame"),
         ],
         caption="""You changed one table. Two questions follow: what broke, and what exactly changed?

What breaks is a dependency question. Lineage by Noesis shows every view, function and procedure that reads or writes that table.

What changed, and who changed it, is a history question. GitQL by Noesis keeps every schema change as a commit, so gitql log and gitql blame answer it.

Lineage is free and open source. GitQL is in beta. Comment LINEAGE or GITQL and we'll DM you the link.

#database #sqlserver #postgresql"""),
    dict(id="r2", day="2026-12-18", time="13:30", prod="gitql", title="One binary. No Oracle client.",
         length=14, keyword="GITQL", hook_formula="#13 Before And After, On Screen", hook_score=62.6,
         setup="B on camera holding a laptop. Screen-record downloading and running the single gitql binary.",
         beats=[
             ("B", "No Oracle client. No ODBC. 1 binary.", "1 binary. Nothing else.", "B to camera"),
             ("A", "So I don't install drivers first?", "No drivers?", "A, surprised"),
             ("B", "GitQL is one static binary for Windows, macOS and Linux.", "Windows · macOS · Linux", "Screen: the download"),
             ("B", "Same commands on Postgres, MySQL, SQL Server and Oracle.", "4 engines, same commands", "Screen: gitql target add"),
             ("A", "Comment GITQL. 1 binary, and you're in.", "Comment GITQL", "A to camera"),
         ],
         caption="""No Oracle Instant Client. No ODBC runtime. One binary.

GitQL by Noesis ships as a single static binary for Windows, macOS and Linux, with the same commands on PostgreSQL, MySQL, SQL Server and Oracle.

It's in beta, and free during the beta. Comment GITQL and we'll DM you the waitlist.

""" + TAGS_GITQL),
    # ---------------- Sat 12-19
    dict(id="a1", day="2026-12-19", time="09:30", prod="embed", title="A dashboard tool shouldn't change 1 row",
         length=14, keyword="EMBED", hook_formula="#2 Negative Command", hook_score=77.8,
         setup="A on camera. Screen-record the datasource screen showing a read-only user, and the query timeout setting.",
         beats=[
             ("A", "Your dashboard tool shouldn't change 1 row.", "Shouldn't change 1 row", "A to camera"),
             ("B", "Embed connects with a read-only user by default.", "Read-only user", "Screen: datasource screen"),
             ("B", "Queries have timeouts and row caps.", "Timeouts + row caps", "Screen: settings"),
             ("A", "Even a write-capable login runs in a transaction that can't persist.", "Writes never persist", "A to camera"),
             ("B", "Comment EMBED. Not 1 row changes.", "Comment EMBED", "B to camera"),
         ],
         caption="""A dashboard tool shouldn't be able to change a single row in your database.

Embed by Noesis connects with a read-only user by default, with statement timeouts and row caps on every query. If an admin explicitly accepts a write-capable login, queries still run in a transaction that can't persist.

Datasource credentials are encrypted and every workspace keeps an audit log.

Comment EMBED and we'll DM you the link to start free.

""" + TAGS_EMBED),
    dict(id="a2", day="2026-12-19", time="13:30", prod="studio", title="3 things we will never ask for",
         length=22, keyword=None, hook_formula="#12 The Objection", hook_score=77.8,
         setup="Both on camera, side by side. Count on fingers. No screen recording needed.",
         beats=[
             ("A", "3 things we will never ask for.", "3 things we never ask for", "Both in frame"),
             ("B", "1. sa on your SQL Server.", "1. sa", "B, one finger"),
             ("B", "Lineage needs VIEW DEFINITION. That's it.", "VIEW DEFINITION only", "B to camera"),
             ("A", "2. Your schema on our servers.", "2. Your schema", "A, two fingers"),
             ("A", "GitQL history lives in your own Git repo.", "History stays in your Git", "A to camera"),
             ("B", "3. A tenant ID from the browser.", "3. Tenant ID from the browser", "B, three fingers"),
             ("B", "Embed takes it only from a signed token.", "Signed token only", "B to camera"),
             ("A", "Comment the tool you want. All 3 are linked.", "Comment the name", "Both in frame"),
         ],
         caption="""Three things we will never ask you for.

1. sa on your SQL Server. A Lineage by Noesis scan needs VIEW DEFINITION and reads catalog views.
2. Your schema on our servers. GitQL by Noesis keeps your schema history in your own Git repository.
3. A tenant ID from the browser. Embed by Noesis takes the tenant only from a signed token your server mints.

Comment LINEAGE, GITQL or EMBED and we'll DM you the link.

#database #security #buildinpublic"""),
    # ---------------- Sun 12-20 (C3 automatic 18:30)
    dict(id="n1", day="2026-12-20", time="09:30", prod="lineage", title="Inherited a database? The first hour",
         length=18, keyword="LINEAGE", hook_formula="#5 Time Collapse", hook_score=80.8,
         setup="B on camera with a coffee, Sunday-morning feel. Screen-record a scan, render and the map, on a demo database.",
         beats=[
             ("B", "You inherited 1 database. Here's the first hour.", "Inherited 1 database", "B to camera, coffee"),
             ("B", "Minute 1: scan it with a read-only login.", "Min 1: read-only scan", "Screen: uvx noesis-lineage scan"),
             ("A", "Minute 5: render the map. One HTML file.", "Min 5: render the map", "Screen: render command"),
             ("A", "Then find the objects everything depends on.", "What everything depends on", "Screen: map, biggest node"),
             ("B", "Check what failed to parse. That's where to look first.", "Read the failures first", "Screen: parse status"),
             ("A", "Comment LINEAGE. Make your first hour count.", "Comment LINEAGE", "A to camera"),
         ],
         caption="""You've just inherited a database nobody documented. Here's a first hour that tells you something.

1. Scan it with a read-only login: uvx noesis-lineage scan --server sql01 --database Sales --user report_reader -o sales.json
2. Render it: uvx noesis-lineage render -i sales.json -o sales.html. One offline HTML file.
3. Find the objects everything else depends on.
4. Check the parse status. What failed or parsed partly is where to look first.

Lineage by Noesis is free and open source, for SQL Server and PostgreSQL. Nothing is uploaded. Comment LINEAGE and we'll DM you the repo.

""" + TAGS_LINEAGE),
    dict(id="n2", day="2026-12-20", time="13:30", prod="embed", title="Your agent can write the token route",
         length=16, keyword="EMBED", hook_formula="#2 Negative Command", hook_score=84.4,
         setup="A on camera at the laptop with Claude Code open. Screen-record the agent using the Embed skill on a demo app.",
         beats=[
             ("A", "Stop hand-writing token routes. Your agent can.", "Stop hand-writing token routes", "A to camera"),
             ("B", "Embed has a Claude skill and an MCP server.", "Claude skill + MCP server", "Screen: Claude Code"),
             ("A", "It writes the token route and the client component.", "Token route + component", "Screen: the generated route"),
             ("B", "It mints short-lived test tokens and runs the go-live checklist.", "Test tokens + go-live checks", "Screen: checklist output"),
             ("A", "Comment EMBED. Let your agent write the token route.", "Comment EMBED", "A to camera"),
         ],
         caption="""Stop hand-writing the token route for your embedded dashboards. Your coding agent can do it.

Embed by Noesis ships a Claude skill and an MCP server. Claude Code can write the server-side token route and the client component, mint short-lived test tokens and run the go-live checklist with you.

The tenant still comes only from the signed token your server mints, and the filter is injected on our server.

Comment EMBED and we'll DM you the link to start free.

""" + TAGS_EMBED),
]

from hinglish import HI  # noqa: E402

for _r in SHOOT:
    _r["beats"] = [(w, HI[_r["id"]][k], c, s, en) for k, (w, en, c, s) in enumerate(_r["beats"])]
