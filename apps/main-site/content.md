# Noesis marketing site: design brief for Google Stitch

Paste **Part 1** into Stitch as the prompt. Attach or paste **Part 2** as the page copy, one screen at a time (Stitch does best with one page per generation). **Part 3** is the motion spec to hand to whoever codes the design, because Stitch exports static screens.

All copy below is the real site copy. Do not let Stitch invent metrics, logos, testimonials or customer names.

---

## Part 1: Stitch prompt

```
Design the marketing homepage for Noesis, a small studio that builds developer tools for SQL databases. Tagline: "Clarity, built." Audience: backend developers, DBAs and SaaS founders. It should feel like a precise engineering tool, closer to Linear, Vercel docs or a well-made terminal than to a startup landing page.

Visual direction
- Dark-first. Background #0A0D12, raised surfaces #11161E, hairline borders #1E2631, text #E6EBF2, muted text #8A96A8. One accent only: blue #6F9BFF (light mode #1F4FD1 on #F6F7F9).
- Type: Newsreader 500 for display headlines only (serif, tight tracking, large). IBM Plex Sans 400/500/600 for UI and body. IBM Plex Mono for code, commands, labels and numbers.
- 12-column grid, 1200px max width, generous vertical spacing (120px between sections on desktop). Left-aligned section headings; only the hero is centered.
- Corners 8-12px. 1px borders instead of shadows. No glow, no blur blobs.
- Real product visuals instead of illustrations: a dependency graph of tables and stored procedures (nodes as small mono-labelled boxes joined by thin orthogonal lines), a terminal showing a CLI command and its output, an embedded bar/line dashboard inside a fake SaaS window, a schema diff with + and - lines.

Do NOT use: purple-to-blue gradients, glassmorphism, floating 3D blobs or orbs, glowing borders, emoji, stock photos of people, generic isometric illustrations, "trusted by" logo rows, testimonial cards, star ratings, invented stats ("10x faster", "99.9%"), three identical icon cards with vague titles, gradient text, sparkle icons, the word "AI-powered" or "revolutionize/seamless/unlock/supercharge".

Sections, in order
1. Nav: wordmark "noesis", links Products, Lab, Pricing, Open source, Changelog; secondary button "Open console".
2. Hero: eyebrow pill "Noesis · Database tools", headline "Clarity, built.", one-paragraph description, buttons "Explore products" (primary) and "Open console" (secondary), a row of the three product names each with a small blue dot. Below: a wide product visual combining the lineage graph and a terminal.
3. Core products: heading "Map it, version it, share it." and three cards (Lineage, Embed, GitQL), each with a status badge (Live, Live, Beta), one-liner, and a small inline visual specific to the product, not an icon.
4. Embed feature: split layout, dashboard-in-a-window visual left, trust bullets and a React code block right.
5. Lineage feature: text left, a "procedure card" right showing a stored procedure name with Reads / Writes / Rules lists.
6. GitQL feature: text left, terminal code block right.
7. Noesis Lab: a quiet, compact list (not cards) of 5 research projects with a stage label each.
8. Principles: 5 numbered columns separated by 1px lines.
9. Pricing teaser for Embed: 3 plans in INR.
10. Closing CTA band and a plain footer.

Include hover, focus and pressed states for buttons and cards, and a mobile version at 390px.
```

---

## Part 2: Page copy

### Nav
- Wordmark: noesis
- Links: Products · Lab · Pricing · Open source · Changelog
- Button: Open console

### Hero
- Eyebrow: Noesis · Database tools
- H1: Clarity, built.
- Body: Noesis builds focused tools for the databases teams already run: map legacy SQL with Lineage, version-control schemas with GitQL, and ship customer-facing dashboards with Embed. From Greek *noesis*, pure understanding.
- Primary: Explore products
- Secondary: Open console
- Product row: Lineage · Embed · GitQL

### Core products
- Eyebrow: Core products
- H2: Map it, version it, share it.
- Lead: Three focused tools for the SQL databases teams already run. Each one is read-only or local-first by default and clear about what it touches.

| Product | Status | One-liner |
|---|---|---|
| Lineage by Noesis | Live · Open source | See how your SQL Server and PostgreSQL tables, views and stored procedures connect. |
| Embed by Noesis | Live | Secure, beautiful dashboards inside your own product. |
| GitQL by Noesis | Beta | Git-style version control for your database schema. |

### Embed (featured)
- Eyebrow: Featured live product
- H2: Give every customer their own analytics, without building it.
- Lead: Customers expect dashboards inside the software they pay for. Building them takes months, and embedded-analytics tools are usually priced for large companies.
- Bullets:
  - Read-only customer database connections with statement timeouts and row caps
  - Tenant isolation enforced server-side from verified tokens
  - Encrypted datasource credentials and workspace audit logs
- Code block label: Render the dashboard in your app
  ```tsx
  'use client';
  import { NoesisDashboard } from 'noesis-embed/react';

  export function SalesDashboard() {
    return (
      <NoesisDashboard
        dashboardId={dashboardId}
        getToken={async () => {
          const res = await fetch('/api/noesis-token', { method: 'POST' });
          return (await res.json()).token;
        }}
      />
    );
  }
  ```
- Links: Explore Embed → · Embed documentation →
- How it works: 1. Connect read-only · 2. Model datasets and dashboards · 3. Drop in the SDK

### Lineage
- Eyebrow: Built in the open
- H2: Map your legacy database in one command.
- Lead: See how your SQL Server and PostgreSQL tables, views and stored procedures connect.
- Body: Years of business logic live in stored procedures nobody fully understands, so every change is risky and new developers take months to ramp up.
- Bullets:
  - Runs locally on your machine; nothing is uploaded unless you run an explicit share command
  - Read-only catalog inspection
  - Open source under Apache-2.0
- Procedure card (visual): `dbo.usp_CloseMonth` · Reads: `Sales.Orders`, `Sales.Invoices` · Writes: `Finance.Ledger` · Rules: `WHERE Status = 'Posted'`, `SUM(Amount) GROUP BY Region`
- Command: `uvx noesis-lineage scan`
- Links: Explore Lineage → · Open local viewer →

### GitQL
- Eyebrow: Now in beta
- H2: Branch, diff and merge your database like code.
- Lead: Schema changes still travel as hand-written migration scripts and quick edits in SSMS or pgAdmin. Nobody can say exactly what changed, who changed it, or whether production still matches what was reviewed.
- Bullets:
  - Nothing runs against your database until you run gitql apply on a plan you have reviewed
  - Least-privilege setup scripts you can read before granting access
  - Your schema history lives in your own Git repository, not on Noesis servers
- Code block label: Put a PostgreSQL schema under version control
  ```bash
  gitql init
  gitql target add dev --engine postgres --dsn "postgres://app@localhost:5432/app"
  gitql target use dev
  gitql snapshot                         # read the live schema into canonical files
  gitql commit -m "baseline"
  gitql diff --live --target dev         # object-level diff: live database vs HEAD
  gitql plan --out migration_plan.sql    # dependency-ordered SQL with risk warnings
  gitql apply --dry-run                  # show what would run; nothing executes
  ```
- Links: Explore GitQL → · Join the beta →

### Noesis Lab
- Eyebrow: Noesis Lab · in R&D
- H2: What we are researching next.
- List:
  - Atlas: Property markets on a map: land use, transit, amenities and price trends. (Research preview)
  - Nook: The cloud for software with one to ten users. (Prototype)
  - Terra: Versioned, source-cited location data and site scores you can defend. (Design stage)
  - Patchwire: Your code keeps working when a third-party API changes. (Design stage)
  - Tandem: Shared live agent sessions your whole team can watch, steer and hand off. (Design stage)
- Link: About Noesis Lab →

### Principles
- Eyebrow: Shared principles
- H2: How every Noesis product is built.
- Lead: Five non-negotiable rules shared by every Noesis product, including the ones still in the Lab.
1. **Your data stays yours.** Read-only access, local-first where possible, and no training on customer data.
2. **Provenance by default.** Every number, layer and change links back to its source and as-of date.
3. **Human in control.** Agents propose and people approve, with clear diffs and audit logs.
4. **Small and honest pricing.** Transparent INR tiers without per-viewer traps, and free open-source tools.
5. **Built in the open.** Open-source tools where it helps teams adopt and inspect the work.

### Pricing (Embed)
| Plan | Price | Limits | Notes |
|---|---|---|---|
| Free | ₹0 / month | 2 dashboards, 50 monthly active viewers | Powered by Noesis badge |
| Starter | ₹2,999 / month | 10 dashboards, 1,000 monthly active viewers | Your branding, no badge |
| Growth | ₹9,999 / month | 50 dashboards, 10,000 monthly active viewers | White-label, custom themes, audit logs |

The Lineage CLI is free and open source, and the Lineage app has a free tier with paid plans. GitQL is free during the beta.

### Closing CTA
- H2: Start with the database you already run.
- Buttons: Explore products · Open console

### Footer
Products · Lab · Pricing · Open source · Changelog · About · Contact · Privacy · Terms
© 2026 Noesis

---

## Part 3: Motion spec (for implementation)

Principle: motion explains state or draws the eye to one thing. Nothing loops forever, nothing bounces, nothing moves while the user reads.

**Tokens**
- Easing: `cubic-bezier(0.2, 0, 0, 1)` for entrances, `cubic-bezier(0.4, 0, 1, 1)` for exits.
- Durations: 120ms (hover, press), 200ms (small UI), 400ms (section reveals), 700ms max (hero sequence).
- Distance: entrances move 8-12px, never more. No scale above 1.02.

**Hero (once, on load)**
1. Eyebrow, headline, body, buttons fade up in sequence, 60ms stagger, 400ms each.
2. The lineage graph draws itself: nodes fade in left to right, then edges trace along their path (SVG `stroke-dashoffset`), 700ms total.
3. The terminal types `uvx noesis-lineage scan` at a steady pace, then prints the output lines instantly with a blinking caret that stops after 3 blinks.

**Scroll reveals**
- Each section heading and its content fade up 8px at 15% visibility, once only (`IntersectionObserver`, no scroll-jacking, no parallax).
- Product cards stagger 50ms.

**Product visuals (on reveal, once)**
- Embed: bars grow from the baseline and the line chart draws in, 500ms; a tenant pill switches from "Acme Clinics" to "Northwind School" once and the chart values crossfade, showing isolation.
- Lineage procedure card: Reads, Writes, Rules lines appear one by one, 40ms stagger.
- GitQL: diff lines appear in order, `+` lines tinted green and `-` lines red at 10% opacity.

**Interaction**
- Buttons: background shift + 1px translate on press, 120ms.
- Cards: border colour moves to the accent at 40% and the inline visual nudges 2px; no lift shadow.
- Hovering a lineage node highlights its connected edges and dims the rest to 30%.
- Arrow links: arrow slides 3px right.
- Visible focus ring: 2px accent outline, 2px offset.

**Rules**
- Respect `prefers-reduced-motion`: show final states, keep only opacity fades under 150ms.
- Animate only `opacity` and `transform` (plus SVG stroke). No layout-shifting animations.
- No auto-playing carousels, marquees, cursor-follow effects, particle backgrounds or animated gradients.

---

## Anti-slop checklist (review every Stitch output against this)
- [ ] Only one accent colour; no gradients on text or buttons
- [ ] No invented numbers, logos, testimonials, or "trusted by"
- [ ] Every visual shows the actual product (graph, terminal, dashboard, diff), not abstract shapes
- [ ] Headings are specific sentences, not "Powerful. Simple. Fast."
- [ ] No identical three-icon-card grids with one-word titles
- [ ] Serif only on display headlines; mono for code, commands and numbers
- [ ] Copy matches Part 2 word for word
- [ ] Mobile layout keeps the code blocks scrollable, not shrunk
