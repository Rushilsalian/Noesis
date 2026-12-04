# Noesis

**See your data clearly.**

*Noesis* (Greek: "pure understanding") is a family of data-visualisation products for teams that need to understand complex data quickly: what their legacy database really does, what their customers' numbers look like, and where a property market is heading.

| Product | For | In one line |
|---|---|---|
| **Noesis Lineage** | Developers, data engineers, IT teams | See how your SQL Server tables and stored procedures connect, as an interactive map. Free and open source. |
| **Noesis Embed** | SaaS companies | Put beautiful, secure dashboards inside your own app for your customers, at Indian pricing. |
| **Noesis Atlas** | Real-estate developers, lenders, investors | Explore property markets on a map: projects, launches and price trends by micro-market. |
| **GitQL** | Database teams, platform engineers | Git-style version control for database schemas on PostgreSQL, MySQL, SQL Server and Oracle. Separate repo (`v500nm/gitQL`, private, Go); early access. |

---

## Noesis Lineage — understand your legacy database

**The problem:** years of business logic sit inside SQL Server stored procedures. Nobody knows which procedure touches which table, so every change is risky and new developers take months to ramp up.

**What it does**
- Run one command against your database. Nothing is sent to us.
- Get an interactive map of tables, views and stored procedures, and how data flows between them.
- Click any procedure to see the tables it reads and writes and the business rules (filters, joins) inside it.
- Search, filter by schema and export the map. Optionally share a read-only link with your team.

**Who it's for:** teams maintaining ERP or in-house systems on Microsoft SQL Server, consultants doing audits or migrations.

**Price:** free and open source.

---

## Noesis Embed — dashboards inside your product

**The problem:** your customers want reports and dashboards inside your app. Building them in-house takes months, and global embedded-analytics tools are priced in dollars for large companies.

**What it does**
- Connect your database (PostgreSQL, MySQL or SQL Server) with a read-only user.
- Define datasets once: which table, which columns are measures and dimensions, and which column separates one customer from another.
- Build dashboards in a visual editor.
- Add them to your app with a few lines of code (React component or web component).
- Each of your customers sees only their own data, enforced on every query.
- Your branding, your colours, no "powered by" badge on paid plans.

**Who it's for:** Indian and global B2B SaaS companies (clinic, school, logistics, real-estate, HR, retail software) that want customer-facing analytics without building it.

**Price:** monthly plans in INR based on dashboards and monthly active viewers. Free plan for development.

---

## Noesis Atlas — property markets on a map

**The problem:** land and pricing decisions rely on scattered public data, broker opinions and spreadsheets.

**What it does**
- Map of micro-markets with registered projects, launch timelines and unit supply.
- Price and transaction trends by micro-market and property type.
- Compare micro-markets side by side; export charts for board and lender decks.
- Every number shows its source and date.

**Who it's for:** developers planning land purchases and launches, lenders assessing projects, channel partners and investors.

**Price:** subscription per city. Launching first with Mumbai Metropolitan Region.

---

## Trust and security

- **Your data stays yours.** Lineage runs on your machine. Embed connects with read-only access and never stores your raw data beyond short-lived caches.
- **Every customer isolated.** Embed applies your customer filter on every query, server-side.
- **Encrypted credentials** and full audit logs.
- **Sources shown.** Atlas shows where every figure comes from.

---

*Noesis: see your data clearly.*
