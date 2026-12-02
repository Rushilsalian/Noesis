# Purpose — Noesis

## Mission

Noesis turns complex data into clear, explorable visuals, so people can understand systems, customers and markets without wading through raw tables, SQL or spreadsheets.

*Noesis* is Greek for "understanding" or "insight". Every product here exists to produce that.

## Why this company exists

Useful data is usually locked inside databases, legacy stored procedures and dense reports. Each of our products takes one kind of hard-to-read data and makes it visible:

- Teams inherit SQL Server estates that nobody can map.
- SaaS products need dashboards for their customers, and building them safely, with tenant isolation, is slow and risky.
- Property markets are scattered across sources that are hard to compare spatially.

## Products

| Product | What it does | Who it's for |
|---|---|---|
| **Noesis Lineage** | Open-source CLI and viewer that maps SQL Server tables and stored procedures and shows how data flows between them. | Data engineers, DBAs, anyone inheriting a legacy database |
| **Noesis Embed** | Embedded, multi-tenant dashboards that SaaS products drop into their own app. | SaaS builders who want customer-facing analytics without building it |
| **Noesis Atlas** | Real-estate market maps and trends. | Buyers, investors, analysts |

## Shared principles

These apply to every product. The enforceable versions are in `CLAUDE.md`.

1. **Trust first.** Customer data access is read-only. Tenant isolation is enforced server-side. Lineage never uploads anything unless the user explicitly shares.
2. **Clarity over volume.** A visual should answer a question. If it doesn't, it doesn't ship.
3. **Open where it helps adoption.** Lineage and the Embed SDK are open source. Hosted and multi-tenant services are the product.
4. **Licensed data only.** Atlas ingests a source only after its terms are recorded and permit the use.
5. **Small and boring infrastructure.** Vercel, Supabase, one shared database with `noesis_`-prefixed objects. No servers to babysit.
6. **Secrets stay out.** Nothing sensitive in code, logs or the repo.

## What we are not

- Not a general-purpose BI tool competing on breadth.
- Not a data broker. We don't sell or resell customer data.
- Not a tool that writes to customer databases.

## How the products fit together

The products share one stack and one visual language (ECharts, React Flow, MapLibre; common contracts in `packages/shared`) but solve different problems. Each can stand alone. Shared packages exist so a fix or improvement in one benefits all.

## Where to read next

- `CLAUDE.md` — rules and conventions
- `TechnicalArchitecture.md` — how it is built
- `Execution.md` — plan and phases
- `docs/handoffs/INDEX.md` — current state of work
