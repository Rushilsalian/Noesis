# Noesis

**Clarity, built.**

*Noesis* (Greek: "pure understanding") is a product studio building focused software that turns complexity into understanding across data, places, code and cloud.

Every product carries its own short name and the studio endorsement (**`<Product> by Noesis`**), grouped into four product families:

| Family | Product | Status | For | In one line |
|---|---|---|---|---|
| **Data** | **Lineage by Noesis** | Live | Developers, data engineers, IT teams | See how your SQL Server tables and stored procedures connect, as an interactive map. Free and open source. |
| **Data** | **Embed by Noesis** | Live | SaaS companies | Secure, beautiful dashboards inside your own product, with server-side tenant isolation. |
| **Geo** | **Atlas by Noesis** | Live | Real-estate developers, lenders, investors | Property markets on a map: projects, supply and price trends, powered by Terra. |
| **Geo** | **Terra by Noesis** | Early access | Real-estate analysts, appraisal and brokerage teams | Versioned, source-cited location data and site scores you can defend. |
| **Developer & AI** | **Patchwire by Noesis** | Early access | TypeScript teams running third-party APIs | Keeps your code working when a third-party API changes, via compiler- and test-verified PRs. |
| **Developer & AI** | **Tandem by Noesis** | Early access | Engineering teams running AI agents | Shared live agent sessions your whole team can watch, steer and hand off. |
| **Cloud** | **Nook by Noesis** | Early access | Solo builders, freelancers, small agencies | The cloud for software with one to ten users. |

---

## Data

### Lineage by Noesis (Live, open source)
- Run `uvx noesis-lineage scan` against your SQL Server. Nothing leaves your machine unless you run an explicit share command.
- Explore an interactive map of tables, views and stored procedures, with extracted business rules (filters, joins, aggregations).
- Self-contained HTML export or optional workspace share links. Licensed under Apache-2.0.

### Embed by Noesis (Live)
- Connect PostgreSQL, MySQL, SQL Server, or cloud warehouses with a read-only user.
- Define datasets once with a tenant column, build dashboards visually, and drop in the open-source React or web component SDK (`noesis-embed`, Apache-2.0).
- Monthly plans in INR with a free development tier.

---

## Geo

### Atlas by Noesis (Live)
- Explore micro-markets on an interactive map with registered projects, launches, supply and price trends (starting with Mumbai Metropolitan Region and Bengaluru).
- Compare micro-markets side by side and export PNG/CSV with source key and as-of date on every figure.

### Terra by Noesis (Early access)
- Versioned, provenance-tracked geospatial ingestion and rule-based site-suitability scoring.
- Powers the data layers inside Atlas and exposes a vector-tile API; restricted data is never published.

---

## Developer & AI

### Patchwire by Noesis (Early access)
- Watches vendor API specs and changelogs, maps affected call sites in TypeScript repos using AST analysis, and opens compiler- and test-verified pull requests.
- Pull-request only; never pushes directly to your branches.

### Tandem by Noesis (Early access)
- Live agent session streaming with presence, driver/observer roles, mid-task redirection, one-click handoff, and replayable audit logs.

---

## Cloud

### Nook by Noesis (Early access)
- Manifest in, live app out: isolated tables, passwordless email-code login, cron jobs, and outbound email for 1–10 user tools.

---

## Shared principles

1. **Your data stays yours:** read-only access, local-first where possible, no training on customer data.
2. **Provenance by default:** every number, layer and change links back to its source.
3. **Human in control:** agents propose, people approve.
4. **Small and honest pricing:** transparent INR and USD tiers, no per-viewer traps.
5. **Built in the open:** open-source tools where it helps adoption (`Lineage`, `noesis-embed` SDK).

---

## Trust & architecture

- **Passwordless email-code auth:** One sign-in works across Noesis apps via short-lived, single-use 6-digit email codes and `HttpOnly` server-verified sessions (no third-party OAuth tracking or browser database keys).
- **Server-side isolation:** All customer queries, lineage shares, and workspace data run strictly on the server with read-only database users, statement timeouts, and Postgres row-level security.
- **Transparent UPI billing:** Live plans are billed in INR via UPI QR with manual verification and explicit renewal reminders—no surprise auto-debits.

---

*Noesis — Clarity, built.*
