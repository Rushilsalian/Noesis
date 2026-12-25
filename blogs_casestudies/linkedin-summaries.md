# LinkedIn summaries (one per blog, ~80-120 words each)

Post the summary on LinkedIn, put the full link in the first comment (not the post body), and use 2-3 hashtags at most. Tailor the opener if you post the same week as the matching reel.

---

**01 Implicit conversion**
Both columns indexed. The JOIN still scans. 🔍
Cause: `int` joined to `varchar`. In SQL Server the lower-precedence side is converted row by row, which kills the index seek. The plan shows it as CONVERT_IMPLICIT.
Fix: make the types match. Stopgap: cast the side that doesn't need its index. Check procedure parameters too.
Careful: PostgreSQL raises an error instead, and MySQL behaves differently. Don't say "every database".
#SQLServer #DatabasePerformance

**02 NOT IN and NULL**
`NOT IN (subquery)` returned zero rows. The data was fine; one NULL was in the subquery. `x <> NULL` is UNKNOWN, so no row passes.
Use `NOT EXISTS`. It isn't poisoned by NULLs. Test with one NULL in your data.
#SQL #DataEngineering

**03 Join fan-out**
Two 10k-row tables, millions of rows out. Or worse, a normal-sized result with wrong totals: each extra one-to-many join multiplies rows, so SUMs inflate quietly.
Aggregate each many-side to one row per key before joining. `DISTINCT` hides it; it doesn't fix it.
#SQL #Analytics

**04 Stale statistics**
Same query, no deploy, suddenly slow. The data changed, so the optimizer's row estimates are wrong. Compare estimated vs actual rows in the plan, check `last_updated` and `modification_counter`, then update statistics and compare plans again.
#SQLServer #PostgreSQL

**05 Blocked, not slow**
CPU idle, query stuck? It's waiting on a lock, not running. Find the head blocker with `blocking_session_id`. Usual culprit: a long-open transaction. Shorten transactions; don't sprinkle NOLOCK.
#SQLServer #DBA

**06 Multi-tenant mistakes**
Seven ways SaaS dashboards leak one customer's data: tenant id from the browser, UI-only filtering, relying on memory, tenant missing from the cache key, an export route without the filter, long-lived tokens, unaudited impersonation. Make isolation structural, then test it adversarially.
#SaaS #Security

**07 Build vs buy**
Charts are 10% of embedded analytics. The rest is datasets, tenant security, caching, limits, reports, audit logs and upkeep. Build if analytics is your product. Buy if it's a feature that keeps customers. Checklist in the post.
#SaaS #EmbeddedAnalytics

**08 Map a legacy database**
Inherited a database nobody understands? Scan the catalog locally (read-only), see reads, writes, calls and business rules per procedure, and trace impact before you change anything. Nothing is uploaded. Limits (dynamic SQL, encrypted modules, triggers) are listed in the post.
#SQLServer #OpenSource

**09 Safe column rename**
Before `sp_rename`: define the change, find dependants, trace at column level, check outside the database (BI, ORMs, ETL), deprecate rather than rip, and attach the impact output to the PR.
#DatabaseEngineering

**10 Local-first lineage**
Your procedures contain business logic. Our lineage CLI scans locally, never touches the network except your database, renders an offline file, and has one upload command (`share`) that only runs when you run it. Open source (Apache-2.0), so you can verify.
#Privacy #OpenSource

**11 AI agents and databases**
Agents rewrite migrations without knowing which procedure reads the column. Give them a local map via an MCP server: impact queries instead of guesses. Safety by design: local stdio, credentials from environment only, scanning off by default, confined paths, graph text labelled untrusted.
#MCP #ClaudeCode

**12 Schema drift**
Production got a hotfix index that staging never saw. Scripts record what you did, not what is. Track the schema in Git, diff per object, plan reviewed migrations, and fail CI on drift. GitQL is in beta for PostgreSQL, MySQL, SQL Server and Oracle.
#DevOps #Databases

**13 Lakh/crore**
`12,345,678` makes an Indian finance reader regroup in their head. Use `Intl.NumberFormat('en-IN')`, add L/Cr compact labels, make notation a setting, and format at display time only.
#India #Dashboards

**14 Build log**
UPI QR + UTR verification instead of a card gateway, email-code login instead of passwords, `noesis_` prefixes on a shared database. What we chose, and the trade-offs we accepted.
#BuildInPublic #SaaS

**15 Dynamic SQL**
Every static dependency tool goes blind where SQL is built at run time. Literal strings can be parsed; runtime-built ones can't. Ours marks them `partial`. Treat those modules as "read by a human".
#SQL #LegacySystems

**16 Triggers**
The trigger nobody remembers writes to tables no procedure mentions. Inventory them with catalog queries. Honest note: our v1 doesn't cover triggers, so do this step manually.
#SQLServer #LegacySystems

**17 Orphan tables**
No readers in the code doesn't mean unused. Check the code, then outside tools, then usage stats, then retire reversibly: rename first, drop after a full business cycle.
#DatabaseCleanup

**18 SQL red flags**
Six smells you can spot in ten seconds: SELECT * views, NOLOCK, functions on indexed columns, DISTINCT as a bandage, OR in joins, ORDER BY in views. Each is a question, not a rule.
#SQL #CodeReview
