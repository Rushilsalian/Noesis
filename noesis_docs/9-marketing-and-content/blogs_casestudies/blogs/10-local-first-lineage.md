---
title: "Why our lineage tool never uploads your schema (and how you can verify it)"
slug: local-first-database-lineage-privacy
type: blog
product: Lineage
keyword: database lineage tool privacy local
meta_description: Schema metadata and stored procedure logic are sensitive. How a local-first lineage CLI works, what the single upload command does, and how to check the claims yourself.
related_content: reels/07-lineage-zero-upload
status: draft
---

# Why our lineage tool never uploads your schema

Your stored procedures contain pricing rules, tenant logic and naming that describes your business. Sending that to a third-party service just to draw a graph is a hard sell for security teams, and often a non-starter.

So Lineage by Noesis is **local first**.

## What stays on your machine

- `scan` connects to **your database** (read-only catalog queries) and nowhere else.
- `render` writes a self-contained `lineage.html` whose content security policy forbids network requests.
- `impact` reads only the local `lineage.json`.
- No telemetry and no update checks.

## The one command that uploads

`share` is the only command that sends anything, and only when you run it. It shows the title, visibility, object count and size, and asks you to confirm. Uploads include procedure logic summaries and rules, so review what you share. `login` talks to Noesis only to sign you in.

## Defaults that reduce what is stored

- Module SQL text is **not** in the output unless you pass `--include-sql`.
- Server and database names are **not** stored unless you pass `--include-names`.
- Output is validated against a published JSON Schema before it is written.

## The hosted viewer, without uploading

You can drop `lineage.json` onto the hosted viewer. The file is read in your browser and not uploaded. You can confirm that in your browser's network tab.

## How to verify, not trust

1. It is **open source (Apache-2.0)**. Read the code.
2. Run a scan with a firewall rule that allows only your database host. It should work.
3. Open `lineage.html` offline. It should work.
4. Watch the network tab while using the hosted viewer.

## Least privilege

SQL Server: `VIEW DEFINITION` is enough (add `VIEW DATABASE STATE` for `--row-counts`). PostgreSQL: any login that can connect. The connection sets read-only intent and nothing is written to your database.

## Why this matters

Trust is a feature you can inspect. We would rather give you a tool you can audit than a promise.

---

*Source: [github.com/usenoesis/Noesis](https://github.com/usenoesis/Noesis). `uvx noesis-lineage --help` to start.*
