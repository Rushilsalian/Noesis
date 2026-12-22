# Launch kit

Post these yourself, from your own accounts. Never ask for upvotes, never use a second account, and always say you built it.

## Standard copy

Use the same words everywhere so search engines and AI assistants connect the profiles.

- **Name:** Lineage by Noesis · **URL:** https://www.usenoesis.dev/products/lineage
- **One line:** Open-source CLI that maps SQL Server and PostgreSQL tables, views and stored procedures down to column level.
- **Paragraph:** Lineage by Noesis reads your database catalog with a read-only login, parses every view, procedure and function, and shows what reads, writes and calls what. Trace a column downstream before you rename it, or upstream to see where a number comes from. It runs on your machine and uploads nothing unless you run the share command. Apache-2.0.
- **Tags:** data lineage, sql server, postgresql, stored procedures, impact analysis, cli, mcp

- **Name:** Embed by Noesis · **URL:** https://www.usenoesis.dev/products/embed
- **One line:** Multi-tenant embedded dashboards for SaaS, with tenant isolation enforced on the server.
- **Paragraph:** Embed by Noesis puts customer-facing dashboards inside your own product. Connect your database read-only, build dashboards visually and drop in a React or web component. Your server signs a short-lived token for each customer, and the tenant filter is applied to every query on our side. Free plan, then published monthly prices in INR.
- **Tags:** embedded analytics, white label, dashboards, multi-tenant, react, saas

## Backlink queue

Work from the top. Check each site's current submission rules first; these were not verified.

### Links we control (day 1, 30 minutes)

| Where | Now | Change to |
|---|---|---|
| GitHub `Rushilsalian/Noesis` website field | An old Vercel demo URL | `https://www.usenoesis.dev` |
| GitHub `usenoesis/Noesis` | Not checked | Website, description, topics, root LICENSE |
| npm `noesis-embed` | Old Vercel URL | Fixed in the repo; publish 0.1.1 |
| PyPI `noesis-lineage` | GitHub only | Fixed in the repo; ships with the next release |
| Medium, X and LinkedIn profiles | Not checked | Same one-liner and www link |

### Directories (week 2)

AlternativeTo, SaaSHub, LibHunt, StackShare, DevHunt, Console.dev, dbmstools.com (it has a SQL lineage tools category), the official MCP registry, VS Code Marketplace (Lineage extension), Open VSX. For Embed: G2, Capterra India, SaaSHub.

### Lists on GitHub (week 2, after the repo has a README demo and a LICENSE)

Look for awesome lists covering data catalogs, data engineering, SQL Server, PostgreSQL and MCP servers. One pull request each, following its CONTRIBUTING file:

```
- [Lineage by Noesis](https://github.com/usenoesis/Noesis/tree/main/tools/lineage-cli) - CLI that maps SQL Server, PostgreSQL, MySQL, Oracle and Snowflake lineage down to column level. Runs locally. Apache-2.0.
```

### Earned links (weeks 3 to 13)

| Target | Angle | Asset |
|---|---|---|
| SQL Server community blogs and newsletters | `sp_rename` does not update dependants | Rename guide |
| Data engineering newsletters | Column lineage with no database connection | Column-level lineage guide |
| PostgreSQL newsletters | PL/pgSQL lineage from the catalog | Lineage README |
| Indian SaaS communities | Lakh and crore formatting; tenant leak test | Number format and multi-tenant guides |
| dev.to, Hashnode, Medium | Repost guides a week later, canonical set to our URL | Any guide |

Never buy links, swap links in bulk or post in comment sections.

## Show HN

**Title:** `Show HN: Column-level lineage for legacy SQL Server, runs locally`

**URL:** `https://github.com/usenoesis/Noesis/tree/main/tools/lineage-cli`

**First comment** (edit it so every sentence is true for you):

> I built this because inherited SQL Server databases keep their business logic in stored procedures, and the built-in dependency views stop at the object level. They tell you a procedure touches a table, not whether it uses the column you want to rename.
>
> The CLI reads the catalog with a read-only login, parses each module with sqlglot and writes a JSON graph. `impact` traces a column up or down. `render` makes one offline HTML file. There is no telemetry, and nothing is uploaded unless you run `share`.
>
> You can try it without a database: `uvx noesis-lineage scan-files ./sql --dialect tsql`
>
> What it does not do: SQL built at run time is marked partial, not guessed. Triggers, SSIS and Agent jobs are not covered. PostgreSQL, MySQL, Oracle and Snowflake work too, but SQL Server is the most used path.
>
> There is a paid hosted version for teams. The CLI does not need it.
>
> I would like to hear about T-SQL that breaks the parser.

Check the "most used path" line before posting, or remove it. Be free for four hours after posting.

## Reddit

Read each subreddit's self-promotion rule. Spend two weeks answering questions first.

**r/SQLServer: "sp_rename does not update your views and procedures. How do you find what will break?"**

> Renaming a column with `sp_rename` leaves every view and procedure that uses the old name broken until it next runs. `sys.dm_sql_referencing_entities` gives you the objects, but not which ones use that column.
>
> How do you handle this on a large database? I ended up writing an open-source tool that traces it at column level (link in a comment if the mods allow it). I want to know what process other people use, especially with dynamic SQL.

## Product Hunt (Embed, weeks 7 to 9)

Wait until one real customer agrees to comment.

- **Tagline:** Customer dashboards inside your SaaS, isolated per tenant
- **Gallery:** token flow diagram, dashboard builder, embedded result in light and dark, two tenants side by side
- **Maker comment:** the problem, why isolation is on the server, what the free plan includes, what is missing

## LinkedIn, first four posts

Use the versions in `blogs_casestudies/linkedin-summaries.md`. Link to the guide in the first comment.

1. 09, column rename
2. 06, multi-tenant mistakes
3. 13, lakh and crore
4. 08, legacy database map
