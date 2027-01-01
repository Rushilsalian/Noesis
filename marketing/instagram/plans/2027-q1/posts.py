"""90-day plan, 2027-01-05 to 2027-04-29: every automated PostZen reel.

One record per reel. `beats` are (on-screen card <= 6 words, voiceover line). Beat 0 is the hook,
the last beat carries the ask and echoes the hook. Captions are built by `caption()`.
Slots: Tue and Sat 09:30 IST (best measured slot), Thu and Sun 19:30 IST (control).
"""
from datetime import date, timedelta

TAGS = {
    "sql": "#sqlserver #postgresql #sqltips",
    "lineage": "#sqlserver #datalineage #dba",
    "embed": "#saas #embeddedanalytics #dashboards",
    "gitql": "#database #devops #schemamigration",
}
ASK = {
    "LINEAGE": "Comment LINEAGE and we'll DM you the link.",
    "EMBED": "Comment EMBED and we'll DM you the free workspace link.",
    "GITQL": "Comment GITQL and we'll DM you the beta link.",
}
SIGN = {
    "lineage": "Lineage by Noesis. Open source, Apache-2.0.",
    "sql": "From the free guides at usenoesis.dev.",
    "embed": "Embed by Noesis.",
    "gitql": "GitQL by Noesis. Free during the beta.",
}

P = [
    # ---------------- JANUARY ----------------
    dict(id="q01", tag="sql", kw="LINEAGE", hook="NOT IN returned zero rows. One NULL did it.", beats=[
        ("NOT IN → 0 rows", "NOT IN returned zero rows. One NULL did it."),
        ("x NOT IN (1, 2, NULL)", "If the subquery has a single NULL, every comparison becomes unknown."),
        ("unknown ≠ true", "Unknown isn't true, so no row passes the filter."),
        ("use NOT EXISTS", "Use NOT EXISTS instead. It ignores the NULL and returns what you meant."),
        ("Save it", "Save this before NOT IN returns zero rows again."),
    ], body="NOT IN with a subquery returns nothing as soon as the subquery holds one NULL. SQL uses three-valued logic: x <> NULL is unknown, and WHERE only keeps rows that are true.\n\nNOT EXISTS doesn't have the trap. Same rule in SQL Server and PostgreSQL. The full walkthrough is in our guide."),
    dict(id="q02", tag="lineage", kw="LINEAGE", hook="One trigger silently wrote to 3 tables. Your lineage map missed it.", beats=[
        ("1 trigger, 3 hidden writes", "One trigger silently wrote to 3 tables. Your lineage map missed it."),
        ("A hidden write", "A trigger changes data without appearing in any stored procedure."),
        ("table → fires → trigger", "Lineage 0.3.0 adds triggers as nodes, with a fires edge from their table."),
        ("SQL Server + PostgreSQL", "SQL Server and PostgreSQL. Disabled triggers stay on the map, marked disabled."),
        ("Comment LINEAGE", "Comment LINEAGE, and no trigger slips past your lineage map again."),
    ], body="Until now the map showed what procedures read and write. Triggers write too, and nobody sees them until an audit table fills up.\n\nLineage 0.3.0 scans SQL Server and PostgreSQL table and view triggers. Each one is a node with its timing and events, a fires edge from its table, and column lineage from inserted and deleted (or NEW and OLD). Disabled triggers stay in the graph with enabled: false.\n\nDDL, logon and server triggers aren't covered yet. The 3 tables are illustrative."),
    dict(id="q03", tag="embed", kw="EMBED", hook="Tenant 42 becomes 43 in your URL. No hack needed.", beats=[
        ("tenant_id from the browser", "Tenant 42 becomes 43 in your URL. No hack needed."),
        ("?tenant=42 → 43", "Change one number in the request, and you're reading someone else's rows."),
        ("Token signed by your server", "In Embed, your server signs a short-lived token for each customer."),
        ("Filter added on our server", "The tenant filter comes only from that token, and we add it to every query."),
        ("Comment EMBED", "Comment EMBED. Never trust the browser with a tenant id."),
    ], body="The most common multi-tenant dashboard leak: the tenant id travels from the browser, and the server believes it.\n\nEmbed by Noesis never takes it from the client. Your backend mints a short-lived signed token, and the tenant filter is injected server-side on every query. Every embeddable dataset must name its tenant column, or it can't be embedded."),
    dict(id="q04", tag="sql", kw="LINEAGE", hook="sp_rename renamed the column. Your views didn't hear.", beats=[
        ("sp_rename ≠ safe", "sp_rename renamed the column. Your views didn't hear."),
        ("It even warns you", "SQL Server prints a warning: this could break scripts and stored procedures."),
        ("Views, procs, reports", "Anything that names the old column fails the next time it runs."),
        ("Check dependants first", "So find every dependant first. lineage impact with -c lists them, column by column."),
        ("Comment LINEAGE", "Comment LINEAGE before your next sp_rename."),
    ], body="sp_rename changes the column name and nothing else. Views, stored procedures, functions and reports that use the old name break the next time they run, and SQL Server only gives you a warning.\n\nList the dependants before you rename. noesis-lineage impact -c ColumnName walks views, procedures, variables and parameters downstream. Full steps in our rename guide."),
    dict(id="q05", tag="sql", kw="LINEAGE", hook="Your JOIN returned 4x the rows. Your SUM believed it.", beats=[
        ("4x rows, wrong SUM", "Your JOIN returned 4x the rows. Your SUM believed it."),
        ("Many-to-many keys", "Join orders to payments and shipments together, and every pair becomes a row."),
        ("Totals multiply", "Each order total is now counted once per payment and shipment."),
        ("Aggregate first", "Sum each side in its own subquery, then join on the key."),
        ("Check the count", "Compare COUNT before and after the JOIN. Save this."),
    ], body="Join fan-out: two one-to-many joins on the same key multiply rows, and SUM() counts the same amount again and again.\n\nAggregate each child table first, then join the results. And compare COUNT(*) before and after any join you don't trust. Illustrative 4x: the real factor is payments times shipments."),
    dict(id="q06", tag="gitql", kw="GITQL", hook="Your diff shows 400 changed lines. Three of them matter.", beats=[
        ("400 lines, 3 changes", "Your diff shows 400 changed lines. Three of them matter."),
        ("Formatting noise", "Someone re-scripted the schema, and every whitespace change shows up."),
        ("Objects, not text", "GitQL compares tables, columns, indexes, views and procedures as objects."),
        ("gitql diff", "So gitql diff shows the three real changes, and formatting doesn't."),
        ("Comment GITQL", "Comment GITQL. Review three lines, not 400."),
    ], body="Text diffs of SQL scripts drown real changes in formatting. GitQL diffs the schema itself: tables, columns, indexes, views and procedures as objects.\n\nPostgreSQL, MySQL, SQL Server and Oracle, same commands on each. The 400 and 3 are illustrative."),
    dict(id="q07", tag="sql", kw="LINEAGE", hook="Both columns are indexed. The JOIN still scans.", beats=[
        ("Indexed. Still scans.", "Both columns are indexed. The JOIN still scans."),
        ("varchar = nvarchar", "One side is varchar, the other nvarchar. SQL Server converts one to match."),
        ("CONVERT_IMPLICIT", "The plan shows CONVERT_IMPLICIT, and the seek on that index is gone."),
        ("Match the types", "Make both columns the same type and the seek comes back."),
        ("Read the plan", "Indexed isn't enough if the JOIN still scans. Save this."),
    ], body="A join between varchar and nvarchar makes SQL Server convert one side, often the indexed column, so it can't seek. Look for CONVERT_IMPLICIT in the execution plan.\n\nFix the column types, or cast the parameter side, so the indexed column stays untouched. MySQL has the same trap with mismatched collations."),
    dict(id="q08", tag="lineage", kw="LINEAGE", hook="Exit code 1: you just deleted something still in use.", beats=[
        ("exit 1", "Exit code 1: you just deleted something still in use."),
        ("lineage diff in CI", "noesis-lineage diff compares two scans, before and after your change."),
        ("removed_with_dependents", "If an object is gone and something still depends on it, that's a finding."),
        ("--fail-on fails the build", "With --fail-on removed-dependents, the pipeline stops before production does."),
        ("Comment LINEAGE", "Comment LINEAGE, and let exit code 1 catch it."),
    ], body="noesis-lineage diff compares two lineage.json files. It reports removed objects that something still depends on, new parse failures and new unresolved references.\n\nAdd --fail-on removed-dependents and it exits 1, so CI fails. There's a GitHub Actions example in the repo. It reads files only: no network, no database connection."),
    dict(id="q09", tag="sql", kw="LINEAGE", hook="Query hangs at 0% CPU? It's not working, it's waiting.", beats=[
        ("Hanging, CPU idle", "Query hangs at 0% CPU? It's not working, it's waiting."),
        ("blocking_session_id", "In SQL Server, sys.dm_exec_requests shows who is blocking whom."),
        ("Follow the chain", "Follow blocking_session_id until you reach a session that isn't blocked."),
        ("pg_blocking_pids()", "In PostgreSQL, pg_blocking_pids gives the same chain."),
        ("Find the head blocker", "Fix the head blocker, and the query stops waiting. Save this."),
    ], body="A query that hangs with idle CPU is usually waiting, not working. Find the head blocker: the session at the top of the chain that nobody is blocking.\n\nSQL Server: sys.dm_exec_requests.blocking_session_id. PostgreSQL: pg_blocking_pids(pid) with pg_stat_activity. Then fix what it holds open, usually a long transaction."),
    dict(id="q10", tag="embed", kw="EMBED", hook="12,34,567. Your dashboard says 1,234,567.", beats=[
        ("12,34,567", "12,34,567. Your dashboard says 1,234,567."),
        ("Lakh and crore", "Indian users read lakhs and crores. Western grouping makes them do maths."),
        ("Intl en-IN", "In JavaScript, Intl.NumberFormat with en-IN gives the Indian grouping."),
        ("Built into Embed", "Embed has lakh and crore formatting built in, next to international notation."),
        ("Comment EMBED", "Comment EMBED and show 12,34,567 the right way."),
    ], body="Indian digit grouping puts commas after the first three digits, then every two: 12,34,567. Intl.NumberFormat('en-IN') does it in one line.\n\nEmbed by Noesis ships lakh and crore formatting alongside standard notation, so your Indian customers read numbers the way they write them."),
    dict(id="q11", tag="sql", kw="LINEAGE", hook="Same query, 10x slower today, and you didn't change it.", beats=[
        ("Slow today. No change.", "Same query, 10x slower today, and you didn't change it."),
        ("Stale statistics", "The optimizer guessed row counts from statistics taken before a big load."),
        ("Bad estimate, bad plan", "A bad estimate picks a bad plan: wrong join, wrong memory grant."),
        ("UPDATE STATISTICS", "Check the last update date, then run UPDATE STATISTICS on that table."),
        ("Not always the fix", "If the plan doesn't change, it wasn't stats. Save this."),
    ], body="When a query slows down overnight with no deployment, check statistics first. STATS_DATE() shows when each one was last updated.\n\nUPDATE STATISTICS fixes stale estimates. It won't fix a missing index or parameter sniffing, so compare the plan before and after. The 10x is illustrative."),
    dict(id="q12", tag="lineage", kw="LINEAGE", hook="No database connection? You still get lineage, in 6 dialects.", beats=[
        ("No database needed", "No database connection? You still get lineage, in 6 dialects."),
        ("scan-files ./db", "noesis-lineage scan-files reads a folder of .sql files from your repo."),
        ("Six dialects", "T-SQL, PostgreSQL, MySQL, Oracle, Snowflake or ANSI."),
        ("Same map, from Git", "You get the same lineage.json and map, straight from source control."),
        ("Comment LINEAGE", "Comment LINEAGE. No connection string needed."),
    ], body="No credentials? No problem. noesis-lineage scan-files builds lineage.json from the .sql files in a folder, with --dialect tsql, postgres, mysql, oracle, snowflake or ansi.\n\nGood for code review, for repos you can't connect to, and for CI. It also reads dbt projects with scan-dbt."),
    dict(id="q13", tag="sql", kw="LINEAGE", hook="A varchar with no length stores 1 character. Yours too.", beats=[
        ("'hello' → 'h'", "A varchar with no length stores 1 character. Yours too."),
        ("No length = 1", "In a DECLARE, varchar with no length means varchar(1)."),
        ("CAST is 30", "In CAST, no length means 30. Different rule, same silence."),
        ("No error", "SQL Server truncates quietly. No warning."),
        ("Always give a length", "Always write the length. Save this."),
    ], body="varchar with no length is varchar(1) in DECLARE and in column definitions, and varchar(30) in CAST and CONVERT. Either way, SQL Server truncates without an error.\n\nAlways write the length."),
    dict(id="q14", tag="gitql", kw="GITQL", hook="Prod schema changed at 2am. Nobody reviewed it. Did you?", beats=[
        ("Prod ≠ main", "Prod schema changed at 2am. Nobody reviewed it. Did you?"),
        ("Schema drift", "A hotfix in SSMS, an index added at 2am. Production no longer matches review."),
        ("gitql drift", "gitql drift compares the live database with the committed schema."),
        ("Fail the pipeline", "When they differ, it can fail the pipeline before the next deploy breaks."),
        ("Comment GITQL", "Comment GITQL, so nobody's 2am change goes unreviewed."),
    ], body="Schema drift is when production no longer matches what you reviewed: a hand edit, a hotfix, an index someone forgot to script.\n\ngitql drift compares a live database with the committed schema and can fail the build when they differ. Works on PostgreSQL, MySQL, SQL Server and Oracle."),
    dict(id="q15", tag="sql", kw="LINEAGE", hook="SELECT 1/2 returns 0. Your percentages are wrong.", beats=[
        ("1/2 = 0", "SELECT 1/2 returns 0. Your percentages are wrong."),
        ("Integer division", "Two integers divide as integers in SQL Server and PostgreSQL."),
        ("0.5 → 0", "The fraction is thrown away, so every ratio under 1 becomes 0."),
        ("1.0 * a / b", "Cast one side to decimal, or multiply by 1.0 first."),
        ("Save it", "Your percentages are wrong until you cast. Save this."),
    ], body="SELECT 1/2 is 0 in SQL Server and PostgreSQL, because integer divided by integer stays integer. Conversion rates and percentages quietly become zero.\n\nCast one operand to decimal (or numeric) before dividing."),
    dict(id="q16", tag="lineage", kw="LINEAGE", hook="Find tables nobody uses in your SQL Server. One command.", beats=[
        ("Nothing uses these", "Find tables nobody uses in your SQL Server. One command."),
        ("noesis-lineage unused", "unused lists objects nothing else in the database references."),
        ("Broken refs too", "Plus broken references: names used but defined nowhere."),
        ("Then check usage stats", "It's dependency evidence. Confirm with usage stats before you drop anything."),
        ("Comment LINEAGE", "Comment LINEAGE and find what nothing uses."),
    ], body="noesis-lineage unused reads your lineage.json and lists objects nothing in the database references, plus broken references. A table with triggers is reported with low confidence, because writing to it runs code.\n\nIt can't see application code, so treat it as a shortlist. Confirm with usage stats and retire reversibly."),
    # ---------------- FEBRUARY ----------------
    dict(id="q17", tag="sql", kw="LINEAGE", hook="'Ann' + NULL is NULL, not 'Ann'. Check your names.", beats=[
        ("'abc' + NULL = NULL", "'Ann' + NULL is NULL, not 'Ann'. Check your names."),
        ("One NULL kills it", "No middle name, and the whole concatenated string becomes NULL."),
        ("CONCAT() skips NULL", "CONCAT treats NULL as an empty string, in SQL Server and PostgreSQL."),
        ("|| has the same trap", "PostgreSQL's double pipe returns NULL too."),
        ("Use CONCAT", "Use CONCAT for names and addresses. Save this."),
    ], body="With + in SQL Server or || in PostgreSQL, one NULL makes the whole string NULL. Customers without a middle name get a blank full name.\n\nCONCAT() and CONCAT_WS() treat NULL as empty. Use them for anything built from optional parts."),
    dict(id="q18", tag="lineage", kw="LINEAGE", hook="Rename one column. 7 objects break. Know which first.", beats=[
        ("1 column, 7 objects", "Rename one column. 7 objects break. Know which first."),
        ("impact -c", "noesis-lineage impact with -c follows a single column downstream."),
        ("Through everything", "Through views, procedures, variables and parameters."),
        ("Or upstream", "Use -d up to see where a number in a report comes from."),
        ("Comment LINEAGE", "Comment LINEAGE and know which 7."),
    ], body="Column-level lineage answers the question table-level maps can't: if this column changes, which objects use it?\n\nnoesis-lineage impact -c follows column edges downstream, or upstream with -d up, with --max-depth to bound it. The 7 is illustrative: run it on your own database."),
    dict(id="q19", tag="embed", kw="EMBED", hook="2 customers, 1 cache key: you served the wrong chart.", beats=[
        ("Cache key ≠ tenant", "2 customers, 1 cache key: you served the wrong chart."),
        ("Same query text", "Two customers run the same dashboard. Same SQL, same cache key."),
        ("Wrong rows served", "The second one gets the first one's cached result."),
        ("Tenant in the key", "The tenant has to be part of the query and the cache key, set on the server."),
        ("Comment EMBED", "Comment EMBED. Cache the chart, not the leak."),
    ], body="A shared cache key is one of the seven multi-tenant mistakes in our guide. If the tenant isn't part of the key, two customers with the same dashboard can get each other's results.\n\nIn Embed, the tenant filter is injected server-side from a verified token, before the query and its cache entry exist."),
    dict(id="q20", tag="sql", kw="LINEAGE", hook="WHERE YEAR(OrderDate) = 2026 skips your index.", beats=[
        ("YEAR(col) = 2026", "WHERE YEAR of OrderDate equals 2026 skips your index."),
        ("Function on the column", "Wrapping the column in a function hides it from the index."),
        ("Every row computed", "So the database computes YEAR for every row: a scan."),
        (">= and <", "Write a range: on or after January 1st, before next January 1st."),
        ("Save it", "Same result, index seek. Save this."),
    ], body="A function on an indexed column makes the predicate non-sargable: the index can't seek, so the database scans.\n\nRewrite as a range: OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'. Works in SQL Server, PostgreSQL and MySQL."),
    dict(id="q21", tag="gitql", kw="GITQL", hook="Before you drop 1 column, GitQL warns you.", beats=[
        ("DROP COLUMN ahead", "Before you drop 1 column, GitQL warns you."),
        ("gitql plan", "gitql plan writes the migration as dependency-ordered SQL, to a file."),
        ("Warnings up front", "Destructive steps come with a warning before anything runs."),
        ("apply --dry-run", "Dry-run it. Nothing executes until you run gitql apply."),
        ("Comment GITQL", "Comment GITQL. Read the warning before the drop."),
    ], body="gitql plan turns your schema changes into dependency-ordered SQL in a file you can review, with warnings on destructive steps like dropped columns.\n\ngitql apply --dry-run shows what would run. Nothing touches the database until you apply a plan you've read."),
    dict(id="q22", tag="sql", kw="LINEAGE", hook="COUNT(email) said 900. You have 1,000 customers.", beats=[
        ("900 ≠ 1,000", "COUNT of email said 900. You have 1,000 customers."),
        ("COUNT(col) skips NULL", "COUNT of a column counts only non-NULL values."),
        ("COUNT(*) counts rows", "COUNT star counts rows, NULLs included."),
        ("Pick on purpose", "Use COUNT(*) for rows, COUNT(col) for filled values."),
        ("Save it", "Know which COUNT your report uses before you count customers. Save this."),
    ], body="COUNT(column) ignores NULLs, COUNT(*) doesn't. 100 customers without an email and the two numbers differ by 100 (illustrative numbers).\n\nBoth are right. Just make sure the report asks the question you meant."),
    dict(id="q23", tag="lineage", kw="LINEAGE", hook="AI wrote your migration in 30 seconds. It never checked what breaks.", beats=[
        ("Agent ≠ impact check", "AI wrote your migration in 30 seconds. It never checked what breaks."),
        ("noesis-lineage-mcp", "The Lineage MCP server gives agents impact analysis over your lineage file."),
        ("Now on PyPI", "It's on PyPI and runs locally over stdio."),
        ("No share tool", "It uploads nothing, has no share tool, and never sees your password in a prompt."),
        ("Comment LINEAGE", "Comment LINEAGE before your agent writes the next migration."),
    ], body="Coding agents write migrations without knowing what depends on what. noesis-lineage-mcp lets them summarise lineage.json, find objects and trace column or object impact.\n\nIt's on PyPI, runs locally over stdio, makes no network requests and has no share tool. Database passwords come from the server's environment, never from tool arguments. The 30 seconds is illustrative."),
    dict(id="q24", tag="sql", kw="LINEAGE", hook="Add 1 column. SELECT * in your view still won't show it.", beats=[
        ("SELECT * froze", "Add 1 column. SELECT * in your view still won't show it."),
        ("Bound at creation", "A view's column list is fixed when it's created."),
        ("New column missing", "Add a column to the table and the view keeps the old list."),
        ("sp_refreshview", "Refresh it, or better, list the columns by name."),
        ("Save it", "No SELECT star in views. Save this."),
    ], body="In SQL Server a non-schemabound view stores its column list when it's created. Add or reorder table columns and SELECT * in the view can return the old shape, or the wrong columns.\n\nName the columns. If you inherited SELECT * views, sp_refreshview updates them."),
    dict(id="q25", tag="embed", kw="EMBED", hook="Building dashboards in-house? Charts aren't what costs you.", beats=[
        ("Build it yourself?", "Building dashboards in-house? Charts aren't what costs you."),
        ("Charts are the easy part", "Charts take a week. Tenant isolation, caching and permissions take the rest."),
        ("Then every request", "Then every customer wants a different report."),
        ("Or embed it", "Embed connects read-only, builds dashboards visually, and drops in as a component."),
        ("Comment EMBED", "Comment EMBED, before in-house dashboards cost you months."),
    ], body="Build vs buy for customer-facing analytics: the chart library is the small part. Tenant isolation, query limits, caching, theming, scheduled reports and the next customer's custom request are the months.\n\nEmbed by Noesis covers those, with a React and web component SDK and a free development workspace. Our build-vs-buy guide has the checklist."),
    dict(id="q26", tag="sql", kw="LINEAGE", hook="BETWEEN missed 1 full day of your orders. The 31st.", beats=[
        ("BETWEEN missed the 31st", "BETWEEN missed 1 full day of your orders. The 31st."),
        ("Midnight only", "BETWEEN January 1 and January 31 stops at midnight on the 31st."),
        ("datetime has time", "An order at 3pm on the 31st is after that, so it's out."),
        (">= start, < next day", "Use on or after the 1st, and before February 1st."),
        ("Save it", "Half-open ranges catch every order on the 31st. Save this."),
    ], body="With a datetime column, BETWEEN '2026-01-01' AND '2026-01-31' ends at 2026-01-31 00:00:00. Everything later that day is excluded.\n\nUse a half-open range: >= '2026-01-01' AND < '2026-02-01'."),
    dict(id="q27", tag="gitql", kw="GITQL", hook="Who added this index? 1 command shows you, not Slack.", beats=[
        ("Who added this?", "Who added this index? 1 command shows you, not Slack."),
        ("Schema history", "GitQL commits the schema itself, object by object."),
        ("log and blame", "gitql log shows the history. gitql blame shows who changed each object, and when."),
        ("In your Git repo", "The history lives in your own Git repository."),
        ("Comment GITQL", "Comment GITQL. Stop asking who added it."),
    ], body="When a schema change surprises you, the first question is who made it and why. gitql log and gitql blame answer it for tables, columns, indexes, views and procedures, and gitql revert undoes it.\n\nThe history is stored in your own Git repo."),
    dict(id="q28", tag="lineage", kw="LINEAGE", hook="200,000 objects. One scan. Bounded time.", beats=[
        ("200,000 objects", "200,000 objects. One scan. Bounded time."),
        ("Big estates", "Legacy databases get huge: thousands of procedures, tens of thousands of tables."),
        ("Timeouts and caps", "Every catalog query has a timeout, and the object count is capped, by default 200,000."),
        ("Viewer stays readable", "The viewer handles very large graphs, so you can still find your way."),
        ("Comment LINEAGE", "Comment LINEAGE and scan the big one."),
    ], body="Lineage scans very large databases completely, in bounded time. --timeout is 120 seconds per catalog query and --max-objects is 200,000 by default. A lineage file holds up to 200,000 objects and 1,000,000 edges.\n\nThe viewer was rebuilt to keep very large graphs readable."),
    dict(id="q29", tag="sql", kw="LINEAGE", hook="NOLOCK counted your rows twice. Still want it fast?", beats=[
        ("NOLOCK: fast and wrong", "NOLOCK counted your rows twice. Still want it fast?"),
        ("Read uncommitted", "NOLOCK reads data other transactions haven't committed."),
        ("Missed and doubled", "During page splits it can skip rows or read them twice."),
        ("Snapshot isolation", "If blocking is the problem, look at read committed snapshot."),
        ("Save it", "Don't put NOLOCK on money. Save this."),
    ], body="NOLOCK (READ UNCOMMITTED) can return rows that get rolled back, and can skip or double-read rows while pages move. Fine for a rough count, wrong for totals.\n\nIf readers are blocked by writers, read committed snapshot isolation is the usual fix."),
    dict(id="q30", tag="embed", kw="EMBED", hook="Send the dashboard every Monday, without writing a cron.", beats=[
        ("Every Monday, 9am", "Send the dashboard every Monday, without writing a cron."),
        ("Scheduled email", "Embed sends dashboards by email on a schedule."),
        ("Up to 20 people", "Up to 20 recipients per schedule."),
        ("Every delivery logged", "Every delivery is logged, so you can prove it went out."),
        ("Comment EMBED", "Comment EMBED. Monday's dashboard, sent."),
    ], body="Some customers won't log in. Send them the dashboard instead: Embed by Noesis schedules email reports to up to 20 recipients, with every delivery logged."),
    dict(id="q31", tag="sql", kw="LINEAGE", hook="ISNULL cut your text to two characters.", beats=[
        ("ISNULL truncated it", "ISNULL cut your text to two characters."),
        ("Type of the first arg", "ISNULL returns the type of its first argument."),
        ("varchar(2) wins", "If that's varchar 2, the fallback gets cut to 2 characters."),
        ("COALESCE", "COALESCE uses the widest type of all its arguments."),
        ("Save it", "Know when ISNULL cuts your text. Save this."),
    ], body="In SQL Server, ISNULL(a, b) returns a's data type, so a longer fallback b is truncated to fit. COALESCE picks the highest-precedence type across all arguments.\n\nPostgreSQL has COALESCE only."),
    dict(id="q32", tag="lineage", kw="LINEAGE", hook="Lineage now has an app. Free tier included.", beats=[
        ("Lineage app", "Lineage now has an app. Free tier included."),
        ("lineage.usenoesis.dev", "Hosted scans, stored history and team features."),
        ("Free tier", "The free tier gives you 3 hosted scans a month on one datasource."),
        ("CLI stays free", "The CLI, viewer, MCP server and VS Code extension stay free and open source."),
        ("Comment LINEAGE", "Comment LINEAGE for the app link."),
    ], body="The Lineage app at lineage.usenoesis.dev adds hosted scans, stored history and team features. The free tier covers 3 hosted scans a month on 1 datasource; paid plans are in INR.\n\nThe CLI, local viewer and MCP server stay Apache-2.0 and free. Local scans still upload nothing."),
    # ---------------- MARCH ----------------
    dict(id="q33", tag="sql", kw="LINEAGE", hook="NULL = NULL isn't true. Your join just lost 2 rows.", beats=[
        ("NULL = NULL → ?", "NULL = NULL isn't true. Your join just lost 2 rows."),
        ("Joins drop them", "So a join on a nullable key silently drops rows on both sides."),
        ("WHERE col = NULL", "And WHERE column equals NULL never matches anything."),
        ("IS NULL", "Use IS NULL, or IS NOT DISTINCT FROM in PostgreSQL."),
        ("Save it", "Unknown isn't true. Save this."),
    ], body="Any comparison with NULL is unknown, including NULL = NULL. WHERE col = NULL returns nothing, and joins on nullable keys drop the NULL rows.\n\nUse IS NULL. PostgreSQL (and SQL Server 2022) have IS NOT DISTINCT FROM for NULL-safe equality. The 2 rows are illustrative."),
    dict(id="q34", tag="gitql", kw="GITQL", hook="Oracle schema diff. No Instant Client install.", beats=[
        ("No Instant Client", "Oracle schema diff. No Instant Client install."),
        ("One static binary", "GitQL is a single static binary for Windows, macOS and Linux."),
        ("No ODBC either", "No Oracle client, no ODBC runtime to install."),
        ("Four engines", "Same commands on PostgreSQL, MySQL, SQL Server and Oracle."),
        ("Comment GITQL", "Comment GITQL. Download, run, diff."),
    ], body="GitQL ships as one static binary. No Oracle Instant Client and no ODBC runtime, so it runs on a fresh laptop or CI runner.\n\nThe same init, snapshot, diff, plan and drift commands work on all four engines."),
    dict(id="q35", tag="lineage", kw="LINEAGE", hook="Who earns commission? 1 HAVING clause you never documented.", beats=[
        ("Rules in a HAVING", "Who earns commission? 1 HAVING clause you never documented."),
        ("Rules, extracted", "Lineage lists the business rules in each stored procedure."),
        ("Filters, joins, aggregates", "WHERE filters, joins and aggregations, with the SQL they came from."),
        ("When docs don't exist", "It's what you read when nobody wrote the rules down."),
        ("Comment LINEAGE", "Comment LINEAGE and find the HAVING."),
    ], body="Business logic lives in WHERE and HAVING clauses nobody documented. Lineage extracts the rules in each stored procedure: filters, joins and aggregations, with the SQL they came from.\n\nSQL Server and PostgreSQL. Not a replacement for docs; what you read when there aren't any."),
    dict(id="q36", tag="sql", kw="LINEAGE", hook="ORDER BY in your view? SQL Server won't keep it.", beats=[
        ("ORDER BY in a view", "ORDER BY in your view? SQL Server won't keep it."),
        ("TOP 100 PERCENT", "SQL Server only lets you write it with TOP, and then ignores the order."),
        ("Rows in any order", "The outer query decides the order, not the view."),
        ("Order at the end", "Put ORDER BY in the query that reads the view."),
        ("Save it", "Sort last. SQL Server won't keep ORDER BY in a view. Save this."),
    ], body="SQL Server allows ORDER BY in a view only with TOP (or OFFSET), and the optimizer is free to ignore it for TOP 100 PERCENT. A view is a set; it has no order.\n\nSort in the final query."),
    dict(id="q37", tag="embed", kw="EMBED", hook="Describe your dashboard in 1 sentence. Edit the draft.", beats=[
        ("Describe it", "Describe your dashboard in 1 sentence. Edit the draft."),
        ("AI draft", "Type what you want. Embed drafts it from your defined datasets."),
        ("Then arrange", "Arrange charts, filters and metrics visually."),
        ("Still tenant-safe", "Every query still runs read-only, with the tenant filter added on our server."),
        ("Comment EMBED", "Comment EMBED and describe your first one."),
    ], body="Start a customer dashboard by describing it. Embed drafts charts, filters and metrics from the datasets you've defined, and you edit the draft visually.\n\nQueries stay read-only, with timeouts, row limits and the server-side tenant filter."),
    dict(id="q38", tag="sql", kw="LINEAGE", hook="sp_depends is deprecated. Here's what replaced it.", beats=[
        ("sp_depends: retired", "sp_depends is deprecated. Here's what replaced it."),
        ("sys.sql_expression_dependencies", "sys.sql_expression_dependencies lists references by name."),
        ("Misses dynamic SQL", "It can't see dynamic SQL, and some cross-database names stay unresolved."),
        ("Parse the code", "For reads versus writes, you have to parse the module."),
        ("Save it", "Know what your dependency view can't see. Save this."),
    ], body="sp_depends is deprecated. sys.sql_expression_dependencies and sys.dm_sql_referencing_entities replace it, but they record references, not whether a procedure reads or writes, and they can't see dynamic SQL.\n\nLineage parses each module for reads, writes and calls, and falls back to these references when a module can't be parsed."),
    dict(id="q39", tag="lineage", kw="LINEAGE", hook="3 databases, 1 map. No more guessing cross-database calls.", beats=[
        ("3 databases, 1 map", "3 databases, 1 map. No more guessing cross-database calls."),
        ("Cross-database calls", "Sales calls CRM, CRM reads a linked server. Separate scans can't show it."),
        ("noesis-lineage merge", "merge combines several lineage files, each with its own alias."),
        ("One graph", "So cross-database reads and writes join up in one map."),
        ("Comment LINEAGE", "Comment LINEAGE and map all three."),
    ], body="Estates span databases. noesis-lineage merge combines several lineage.json files, each given an alias, so ids become [alias].[schema].[name] and cross-database references connect.\n\nIt reads files only. No network, no database connection."),
    dict(id="q40", tag="gitql", kw="GITQL", hook="Branch your schema like code. 0 hand-written migration scripts.", beats=[
        ("git branch, for schemas", "Branch your schema like code. 0 hand-written migration scripts."),
        ("gitql branch", "Make a branch for a feature's schema changes."),
        ("diff and merge", "Diff it against main, then merge it back."),
        ("Then plan", "GitQL writes the migration plan from the merged result."),
        ("Comment GITQL", "Comment GITQL and branch your schema."),
    ], body="init, snapshot, commit, branch, merge, log, blame, revert: the Git workflow you know, applied to schema objects. Then gitql plan writes the migration from the result.\n\nIn beta and free on PostgreSQL, MySQL, SQL Server and Oracle."),
    dict(id="q41", tag="sql", kw="LINEAGE", hook="DISTINCT hid your duplicates. Your SUM is still 2x wrong.", beats=[
        ("DISTINCT: a bandage", "DISTINCT hid your duplicates. Your SUM is still 2x wrong."),
        ("Why duplicates?", "Duplicates usually mean a join matched more rows than you expected."),
        ("Totals still wrong", "DISTINCT hides them in the list, but SUM still counts them."),
        ("Fix the join", "Find the join that fans out and fix its key."),
        ("Save it", "Ask why before DISTINCT. Save this."),
    ], body="A DISTINCT added to make duplicates go away usually hides a join fan-out. The listing looks right, but aggregates computed over the same join stay wrong.\n\nFind the join that multiplies rows and fix the key. It's on our SQL code review checklist."),
    dict(id="q42", tag="lineage", kw="LINEAGE", hook="Server names in your lineage file? Not unless you ask.", beats=[
        ("No server names", "Server names in your lineage file? Not unless you ask."),
        ("SHA-256 by default", "Server and database names are hashed unless you pass include-names."),
        ("No module SQL", "Full module SQL stays out unless you pass include-sql."),
        ("No table data", "And table data never goes in. The scan reads catalog views only."),
        ("Comment LINEAGE", "Comment LINEAGE. Safe to share, by default."),
    ], body="A default lineage.json carries objects, columns, edges and extracted rules. Server and database names are SHA-256 hashes unless you pass --include-names, and full module SQL is left out unless you pass --include-sql.\n\nRules are real snippets of your SQL, so literals in filters come along. Read the file before you share it."),
    dict(id="q43", tag="sql", kw="LINEAGE", hook="Your procs don't write this table. It still changes.", beats=[
        ("Who writes this?", "Your procs don't write this table. It still changes."),
        ("A trigger", "A trigger on another table writes to it."),
        ("sys.triggers", "List every trigger with sys.triggers, and its body with OBJECT_DEFINITION."),
        ("pg_trigger", "In PostgreSQL, pg_trigger, and the function it calls."),
        ("Save it", "Check triggers when a table still changes. Save this."),
    ], body="Triggers change data without appearing in any procedure. In SQL Server, sys.triggers plus OBJECT_DEFINITION lists them all; in PostgreSQL, pg_trigger and the trigger function.\n\nLineage 0.3.0 puts them on the map, with a fires edge from each table. Our guide has the catalog queries."),
    dict(id="q44", tag="embed", kw="EMBED", hook="Claude writes your embed token route. You review 1 file.", beats=[
        ("Claude writes the route", "Claude writes your embed token route. You review 1 file."),
        ("Skill + MCP server", "Embed has a Claude skill and an MCP server."),
        ("Route and component", "It writes the token route and the client component in your app."),
        ("Go-live checklist", "Mints short-lived test tokens, then runs the go-live checklist."),
        ("Comment EMBED", "Comment EMBED and let Claude write it."),
    ], body="The Embed Claude skill and MCP server let coding agents wire Embed into your app: the server route that signs tokens, the client component, short-lived test tokens and the go-live checklist."),
    dict(id="q45", tag="sql", kw="LINEAGE", hook="Dynamic SQL is 1 blind spot no static tool sees. Not even ours.", beats=[
        ("Dynamic SQL: blind spot", "Dynamic SQL is 1 blind spot no static tool sees. Not even ours."),
        ("EXEC(@sql)", "EXEC and sp_executesql run a string. Static tools can't see what's in it."),
        ("Marked partial", "Lineage marks it partial with a dynamic_sql issue, not silently complete."),
        ("Literals are parsed", "A literal string is parsed. A built one gets flagged for review."),
        ("Save it", "Know where your blind spots are. Save this."),
    ], body="EXEC and sp_executesql run SQL that only exists at run time, so every static dependency tool goes blind there.\n\nLineage parses literal strings and marks modules that build SQL as partial with a dynamic_sql issue and the line number, so you review the gap instead of trusting it."),
    dict(id="q46", tag="gitql", kw="GITQL", hook="Nothing runs until you type apply.", beats=[
        ("Nothing runs", "Nothing runs until you type apply."),
        ("snapshot, diff, plan", "Snapshot, diff and plan only read your database."),
        ("Plan is a file", "The plan is SQL in a file. Review it like any pull request."),
        ("gitql apply", "Only gitql apply executes, and only the plan you reviewed."),
        ("Comment GITQL", "Comment GITQL. Nothing runs until apply."),
    ], body="GitQL separates looking from changing. snapshot, diff, plan and drift read; gitql apply is the only command that executes, and it runs the plan file you reviewed. --dry-run shows it first."),
    dict(id="q47", tag="sql", kw="LINEAGE", hook="Never trust 'unused' stats after a restart. Yours reset Tuesday.", beats=[
        ("Unused since Tuesday", "Never trust 'unused' stats after a restart. Yours reset Tuesday."),
        ("Stats reset", "sys.dm_db_index_usage_stats resets when the service restarts."),
        ("Month-end job", "The monthly report that needs it hasn't run yet."),
        ("Check uptime", "Check sqlserver_start_time before you trust 'unused'."),
        ("Save it", "Retire slowly. Unused stats reset on every restart. Save this."),
    ], body="Index and table usage stats in SQL Server are cleared on restart. Unused since the last reboot isn't unused.\n\nCheck sys.dm_os_sys_info.sqlserver_start_time, wait past month-end and quarter-end, and retire reversibly: rename or revoke before you drop."),
    dict(id="q48", tag="lineage", kw="LINEAGE", hook="Open your lineage map with 0 network access. Still works.", beats=[
        ("Wifi off. Still works.", "Open your lineage map with 0 network access. Still works."),
        ("One HTML file", "render writes one self-contained HTML file."),
        ("connect-src 'none'", "Its Content-Security-Policy blocks every network request."),
        ("Attach it anywhere", "Attach it to a ticket. Nothing to host, nothing to install."),
        ("Comment LINEAGE", "Comment LINEAGE and turn your wifi off."),
    ], body="noesis-lineage render writes the whole map into one HTML file with connect-src 'none', so it can't make network requests. Open it on a plane, attach it to a ticket, hand it to an auditor.\n\nThe hosted viewer at lineage.usenoesis.dev also opens files in your browser without uploading them."),
    # ---------------- APRIL ----------------
    dict(id="q49", tag="sql", kw="LINEAGE", hook="OR in your JOIN turned 1 seek into a scan.", beats=[
        ("OR in the JOIN", "OR in your JOIN turned 1 seek into a scan."),
        ("Two keys, one join", "ON a.id = b.id OR a.code = b.code can't use one index cleanly."),
        ("Scan or spool", "The optimizer often falls back to scans or loops."),
        ("UNION ALL", "Split it into two joins with UNION ALL, and remove overlaps."),
        ("Save it", "Watch for OR in joins, and get the seek back. Save this."),
    ], body="An OR between two join conditions usually stops index seeks. Rewrite as two queries, one per condition, combined with UNION ALL (excluding rows that match both), and compare the plans.\n\nOne of six red flags in our SQL code review checklist."),
    dict(id="q50", tag="embed", kw="EMBED", hook="Every embeddable dataset needs 1 column. No exceptions.", beats=[
        ("One required column", "Every embeddable dataset needs 1 column. No exceptions."),
        ("tenant_column", "In Embed, a dataset without a tenant column can't be embedded."),
        ("Filter on it", "That's the column the server-side filter uses on every query."),
        ("No opt-out", "There's no setting to skip it."),
        ("Comment EMBED", "Comment EMBED. One column, every dataset."),
    ], body="Embed refuses to embed a dataset that doesn't name its tenant column. That column is where the server-side filter from the signed token is applied, on every query.\n\nNo tenant column, no embedding. That's the point."),
    dict(id="q51", tag="sql", kw="LINEAGE", hook="Inherited a database nobody documented? Start here.", beats=[
        ("Inherited it?", "Inherited a database nobody documented? Start here."),
        ("What reads, writes, calls", "First, map what each procedure reads, writes and calls."),
        ("Then triggers and jobs", "Then triggers. Then what runs on a schedule."),
        ("Then usage", "Then what's actually used, from usage stats."),
        ("Save it", "Map the database before you change anything. Save this."),
    ], body="Our guide to mapping a legacy SQL Server or PostgreSQL database: scan the catalog locally, explore reads, writes and calls, check triggers and scheduled jobs, then trace impact before your first change.\n\nLineage now covers the triggers step. SQL Agent jobs are still a manual check."),
    dict(id="q52", tag="lineage", kw="LINEAGE", hook="2 statuses you should never ignore: partial and failed.", beats=[
        ("ok · partial · failed", "2 statuses you should never ignore: partial and failed."),
        ("ok", "OK: every statement parsed. Reads, writes and calls are on the map."),
        ("partial", "Partial: something didn't, like dynamic SQL. The static parts stay."),
        ("failed", "Failed: nothing parsed, like WITH ENCRYPTION. It says so."),
        ("Comment LINEAGE", "Comment LINEAGE, and never ignore partial or failed."),
    ], body="Every view, procedure, function and trigger in a Lineage scan carries a parseStatus of ok, partial or failed, with parseIssues saying why. Failed modules fall back to catalog references so they aren't silently empty.\n\nRead the issues before you trust the map."),
    dict(id="q53", tag="gitql", kw="GITQL", hook="Never send us your schema history. It stays in your Git repo.", beats=[
        ("Your repo, your history", "Never send us your schema history. It stays in your Git repo."),
        ("Plain Git", "GitQL stores schema snapshots and commits in your own Git repository."),
        ("Review in PRs", "So schema changes go through the same pull requests as code."),
        ("No server needed", "There's no hosted service in the loop."),
        ("Comment GITQL", "Comment GITQL. Keep it in your repo."),
    ], body="GitQL keeps schema history in your own Git repo, so schema changes are reviewed in the same pull requests as the code that needs them. Nothing is sent to us."),
    dict(id="q54", tag="sql", kw="LINEAGE", hook="This procedure is WITH ENCRYPTION. Nobody can read it.", beats=[
        ("WITH ENCRYPTION", "This procedure is WITH ENCRYPTION. Nobody can read it."),
        ("Definition hidden", "OBJECT_DEFINITION returns NULL. The source isn't in the catalog."),
        ("Find the source", "The real fix is finding the original script in source control."),
        ("Lineage says failed", "Lineage marks it failed and keeps its catalog references."),
        ("Save it", "Find every encrypted procedure before you migrate. Save this."),
    ], body="Modules created WITH ENCRYPTION hide their definition: OBJECT_DEFINITION returns NULL, so no tool can parse them. List them early in any migration: sys.sql_modules where definition IS NULL.\n\nLineage reports them as failed and falls back to catalog references."),
    dict(id="q55", tag="lineage", kw="LINEAGE", hook="Stop guessing where report numbers come from. Trace 1 column up.", beats=[
        ("Where's it from?", "Stop guessing where report numbers come from. Trace 1 column up."),
        ("impact -d up", "impact with -d up follows a column upstream."),
        ("Through every hop", "Through views and procedures, back to the tables it starts in."),
        ("transform, aggregate", "Each hop says direct, transform or aggregate."),
        ("Comment LINEAGE", "Comment LINEAGE and trace it up."),
    ], body="Column edges carry a kind: direct, transform or aggregate, plus the expression when there is one. noesis-lineage impact -c Total -d up follows a report column back to its source tables.\n\nUse --max-depth to keep it short."),
    dict(id="q56", tag="embed", kw="EMBED", hook="6 databases, read-only by default. Writes never persist.", beats=[
        ("6 databases, read-only", "6 databases, read-only by default. Writes never persist."),
        ("Connectors", "PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake and ClickHouse."),
        ("Timeouts and row caps", "Every query has a timeout and a row cap."),
        ("Writes never persist", "Even a write-capable login runs in a transaction that can't persist."),
        ("Comment EMBED", "Comment EMBED and connect read-only."),
    ], body="Embed connects to PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake and ClickHouse with a read-only login by default. Every query has a timeout and a row cap, results are cached, and workspace actions are audit-logged.\n\nIf an admin explicitly accepts a write-capable login, queries still run in a transaction that can't persist."),
    dict(id="q57", tag="sql", kw="LINEAGE", hook="Six SQL red flags you can spot in seconds.", beats=[
        ("6 red flags", "Six SQL red flags you can spot in seconds."),
        ("SELECT * · NOLOCK", "SELECT star in views. NOLOCK everywhere."),
        ("YEAR(col) · DISTINCT", "Functions on indexed columns. DISTINCT hiding duplicates."),
        ("OR joins · ORDER BY", "OR in joins. ORDER BY in views."),
        ("Save it", "Six red flags, seconds each. Save this."),
    ], body="Our SQL code review checklist: SELECT * in views, NOLOCK everywhere, functions on indexed columns, DISTINCT hiding duplicates, OR in joins and ORDER BY in views.\n\nEach one is a reel on this account. Save this one for your next review."),
    dict(id="q58", tag="lineage", kw="LINEAGE", hook="Got a dbt project? You get lineage for it too, free.", beats=[
        ("dbt → lineage", "Got a dbt project? You get lineage for it too, free."),
        ("scan-dbt", "scan-dbt builds lineage.json from a dbt project."),
        ("Same viewer", "Same map, same impact command, same diff in CI."),
        ("Next to procs", "Merge it with a database scan to see models next to procedures."),
        ("Comment LINEAGE", "Comment LINEAGE and point it at dbt."),
    ], body="noesis-lineage scan-dbt reads a dbt project and writes the same lineage.json, so impact, diff, unused and the viewer work on it. Merge it with a database scan to see dbt models and stored procedures in one graph."),
    dict(id="q59", tag="gitql", kw="GITQL", hook="Same commands on 4 databases. Learn 1 tool, not 4.", beats=[
        ("4 engines, 1 workflow", "Same commands on 4 databases. Learn 1 tool, not 4."),
        ("PG · MySQL · MSSQL · Oracle", "PostgreSQL, MySQL, SQL Server and Oracle."),
        ("init → apply", "init, snapshot, diff, plan, apply, drift. Everywhere."),
        ("One tool to learn", "Teams with mixed estates learn one tool, not four."),
        ("Comment GITQL", "Comment GITQL. Four databases, one workflow."),
    ], body="Mixed estates usually mean a different migration tool per engine. GitQL runs the same workflow on PostgreSQL, MySQL, SQL Server and Oracle, from one binary. Free during the beta."),
    dict(id="q60", tag="sql", kw="LINEAGE", hook="Edit 1 PostgreSQL trigger function. You just changed 50 tables.", beats=[
        ("1 function, 50 tables", "Edit 1 PostgreSQL trigger function. You just changed 50 tables."),
        ("NEW and OLD", "Inside the function, NEW and OLD mean whichever table fired it."),
        ("One change, all tables", "Edit the function, and you change behaviour on every one of them."),
        ("Check the bindings", "List them from pg_trigger before you touch it."),
        ("Save it", "One function, many tables. Save this."),
    ], body="In PostgreSQL one trigger function can be bound to many tables, and NEW and OLD refer to whichever fired it. Changing the function changes all of them.\n\nList bindings with pg_trigger joined to pg_proc. Lineage maps each binding as its own trigger node that calls the function. The 50 is illustrative."),
    dict(id="q61", tag="embed", kw="EMBED", hook="A logo isn't white-label. 3 things your customers actually notice.", beats=[
        ("A logo isn't enough", "A logo isn't white-label. 3 things your customers actually notice."),
        ("Your theme", "White-label means your colours, fonts and spacing, everywhere."),
        ("CSS custom properties", "The noesis-embed SDK themes with CSS custom properties."),
        ("Paid plans", "White-label delivery comes with paid plans."),
        ("Comment EMBED", "Comment EMBED. More than a logo."),
    ], body="White-label analytics needs more than a logo swap: theming that matches your product, tenant isolation you can explain to a customer's security team, and a way out.\n\nThe noesis-embed SDK (React and web component, Apache-2.0) themes with CSS custom properties. White-label delivery is on paid plans. Checklist in our white-label guide."),
    dict(id="q62", tag="lineage", kw="LINEAGE", hook="We compared 4 open-source lineage tools. Including ours.", beats=[
        ("4 tools compared", "We compared 4 open-source lineage tools. Including ours."),
        ("What each reads", "Some read SQL files, some read the live catalog."),
        ("When to pick which", "The guide says when another tool fits better."),
        ("Honest gaps", "Ours included, with its gaps."),
        ("Comment LINEAGE", "Comment LINEAGE for the comparison."),
    ], body="Our comparison of open-source SQL lineage tools for SQL Server: Lineage by Noesis, SQLLineage, InfoTracker and sql-server-lineage. What each reads and when to pick it, including when ours isn't the right one."),
    dict(id="q63", tag="sql", kw="LINEAGE", hook="1 open transaction blocked your whole app.", beats=[
        ("1 open transaction", "1 open transaction blocked your whole app."),
        ("BEGIN, then lunch", "Someone ran BEGIN TRAN in a query window and walked away."),
        ("Locks held", "Every lock it took stays until COMMIT or ROLLBACK."),
        ("Find it", "DBCC OPENTRAN, or idle in transaction in pg_stat_activity."),
        ("Save it", "Commit, then lunch, or your transaction blocks the app. Save this."),
    ], body="An open transaction holds its locks until it ends. A forgotten BEGIN TRAN in a query window can block an entire app.\n\nSQL Server: DBCC OPENTRAN and sys.dm_tran_active_transactions. PostgreSQL: state = 'idle in transaction' in pg_stat_activity, and idle_in_transaction_session_timeout to cap it."),
    dict(id="q64", tag="gitql", kw="GITQL", hook="Undo 1 schema change without writing the rollback yourself.", beats=[
        ("gitql revert", "Undo 1 schema change without writing the rollback yourself."),
        ("Find the commit", "gitql log shows the change that caused it."),
        ("revert", "gitql revert creates the inverse change as a new commit."),
        ("Plan, then apply", "Then plan and apply it like any other change."),
        ("Comment GITQL", "Comment GITQL. Undo, reviewed."),
    ], body="gitql revert creates the inverse of a schema commit, and it goes through the same plan and review as any other change, with destructive-step warnings. Nothing runs until gitql apply."),
    dict(id="q65", tag="lineage", kw="LINEAGE", hook="It uploads nothing. Don't trust us, check the 1 command that can.", beats=[
        ("Uploads nothing", "It uploads nothing. Don't trust us, check the 1 command that can."),
        ("Open source", "The code is Apache-2.0 on GitHub. Read the scan path."),
        ("share asks first", "share is the only upload command, and it asks first, default No."),
        ("No telemetry", "No telemetry, no update checks."),
        ("Comment LINEAGE", "Comment LINEAGE and check it yourself."),
    ], body="Local-first claims should be checkable. The Lineage CLI is open source: scan only opens a connection to your database, render writes an HTML file that can't make requests, and share, the only upload command, shows what it will send and defaults to No.\n\nNo telemetry. Our privacy guide walks through how to verify it."),
    dict(id="q66", tag="embed", kw="EMBED", hook="Customer dashboards inside your SaaS. Start free.", beats=[
        ("Start free", "Customer dashboards inside your SaaS. Start free."),
        ("Connect read-only", "Connect your database with a read-only login."),
        ("Build visually", "Build the dashboard visually, or describe it."),
        ("Drop in the component", "Drop in the React or web component. Your server signs the token."),
        ("Comment EMBED", "Comment EMBED and start free."),
    ], body="Embed by Noesis in four steps: connect read-only, define datasets with a tenant column, build the dashboard, drop in noesis-embed with a token your server signs.\n\nA free development workspace to start, then monthly INR plans paid via UPI."),
]

SLOT = {1: ("09:30", "04:00"), 3: ("19:30", "14:00"), 5: ("09:30", "04:00"), 6: ("19:30", "14:00")}  # Tue Thu Sat Sun


def slots(start=date(2027, 1, 5), end=date(2027, 4, 30)):
    d = start
    while d <= end:
        if d.weekday() in SLOT:
            yield d
        d += timedelta(days=1)


def caption(p):
    hook = p["hook"]
    return f"{ASK[p['kw']]} {hook}\n\n{p['body']}\n\n{SIGN[p['tag']]}\n\n{TAGS[p['tag']]}"


def schedule():
    out = []
    for p, d in zip(P, slots()):
        ist, utc = SLOT[d.weekday()]
        out.append({**p, "date": d.isoformat(), "ist": ist, "utc": f"{d.isoformat()}T{utc}:00Z",
                    "dow": d.strftime("%a"), "caption": caption(p)})
    return out


if __name__ == "__main__":
    import collections
    s = schedule()
    print(len(P), len(s), collections.Counter(x["date"][:7] for x in s), collections.Counter(x["tag"] for x in s))
    print(max(len(x["caption"]) for x in s))
