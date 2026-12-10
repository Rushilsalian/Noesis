# voice.md

## Who we are

- **Name field:** Noesis | Database tools
- **Handle:** @noesis.18
- **What we do:** Focused tools for the databases teams already run.
- **Who we're talking to:** developers, DBAs and data engineers on SQL Server and PostgreSQL; B2B SaaS builders who need customer-facing dashboards; teams shipping schema changes by hand.
- **What we market (core only):**
  - Lineage by Noesis (Live): free, open-source lineage CLI and viewer for SQL Server and PostgreSQL, plus an MCP server and Claude skill.
  - Embed by Noesis (Live): multi-tenant embedded dashboards for SaaS. Free development workspace, then INR plans paid by UPI.
  - GitQL by Noesis (Beta): Git-style version control for schemas on PostgreSQL, MySQL, SQL Server and Oracle. Free during the beta.
- **Noesis Lab** (Atlas, Nook, Terra, Patchwire, Tandem): R&D only. Don't market them. If someone asks, say it's in Noesis Lab at www.usenoesis.dev/lab.

## What we sound like

- Plain, specific, technical. No filler, no greeting, no intro.
- **On camera:** both co-founders (A and B), from 11 Dec 2026. Talk to one person. One speaker per beat, cut on every line.
- **Emoji in captions:** rarely.
- **Do we swear:** no.

## Our positions

1. Know what depends on what before you change it.
2. Database access should be read-only by default.
3. Tenant isolation belongs on the server.
4. A schema deserves the same history as code.

## Off limits

- No invented customers, metrics, testimonials, logos or prices.
- Numbers in hooks (for example "400 procs", "50 customers") are hypothetical examples. Never present them as a customer story.
- Don't say "nothing we make can write to your database": `gitql apply` writes, and Embed accepts a write-capable login once an admin accepts it (queries still never persist).
- Don't present GitQL Hub mode as available; it's in development.
- No customer data, schemas, secrets or tenant values in any asset. Screen-record only demo or dev databases we own.
- No personal contact details of either founder.
- No pricing hypotheses, market sizing, competitor names (except the Flyway/Liquibase comparison on the GitQL page), or internal targets.

## Proof we can use

- Lineage is Apache-2.0 and on PyPI: `uvx noesis-lineage --help`, `uv tool install noesis-lineage` or `pip install noesis-lineage`.
- Lineage never uploads anything unless the user runs a share command. The MCP server runs locally and has no share tool.
- Embed injects the tenant filter on the server from a verified token; every embeddable dataset declares a tenant column.
- GitQL runs nothing against a database until `gitql apply` on a reviewed plan; `gitql drift` catches out-of-band changes.

## The ask

- **Keyword CTAs:** LINEAGE (repo), EMBED (start free), GITQL (beta waitlist).
- **Links:** https://www.usenoesis.dev, https://www.usenoesis.dev/products/gitql, https://github.com/usenoesis/Noesis
