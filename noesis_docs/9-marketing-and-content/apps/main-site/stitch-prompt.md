Design a multi-page marketing site for Noesis, a studio making developer tools for SQL databases. Tagline: "Clarity, built." Audience: backend devs, DBAs, SaaS founders. Feel: a precise engineering tool, like Linear or Vercel docs. One design system, desktop and mobile.

STYLE
- Dark: bg #0A0D12, surface #11161E, 1px borders #1E2631, text #E6EBF2, muted #8A96A8. One accent: blue #6F9BFF. Badges: Live green, Beta amber, Research grey.
- Newsreader 500 serif for headlines only; IBM Plex Sans for body; IBM Plex Mono for code, commands, prices.
- 1200px grid, generous spacing, left-aligned headings (home hero centered), 8-12px corners, borders not shadows.
- Visuals show the real product: a graph of tables and stored procedures, terminals, a dashboard in an app window, schema diffs.
- Nav: noesis, Products, Lab, Pricing, Open source, Changelog, "Open console". Footer: same links plus About, Contact, Privacy, Terms.
- Motion (subtle, once): 8px fade-up on scroll, graph edges draw in, terminal types one command, 1px button press. No loops, parallax or bounce.

NEVER: gradients, gradient text, glassmorphism, glowing blobs, sparkles, emoji, stock people, isometric art, logo walls, testimonials, invented stats, identical 3-icon-card grids, or words like AI-powered, seamless, unlock, supercharge.

1. HOME
Hero: pill "Noesis · Database tools", H1 "Clarity, built.", body "Noesis builds focused tools for the databases teams already run: map legacy SQL with Lineage, version-control schemas with GitQL, and ship customer-facing dashboards with Embed." Buttons "Explore products", "Open console". Visual: lineage graph next to a terminal running "uvx noesis-lineage scan".
"Map it, version it, share it.": three product cards with badge and mini visual:
- Lineage (Live, open source): "See how your SQL Server and PostgreSQL tables, views and stored procedures connect."
- Embed (Live): "Secure, beautiful dashboards inside your own product."
- GitQL (Beta): "Git-style version control for your database schema."
Feature splits: Embed (dashboard visual + React code block), Lineage (procedure card: dbo.usp_CloseMonth, Reads, Writes, Rules), GitQL (terminal: init, snapshot, commit, diff, plan). Then a compact Lab list, 5 principles in columns split by 1px lines (Your data stays yours; Provenance by default; Human in control; Small and honest pricing; Built in the open), and a closing call to action.

2. PRODUCTS
Three large rows: name, badge, one-liner, audience, visual, "Explore". Smaller Lab list below.

3. PRODUCT PAGE (Lineage, Embed, GitQL)
Hero (headline, problem, CTAs, visual), 3 numbered steps, 6 features in 2 columns, 3 trust checks, code block, FAQ, related products.
- Lineage: "Map your legacy database in one command." Steps: Scan locally, Explore the map, Inspect and share. Promise: runs locally, uploads nothing. CTAs "Open viewer", "View on GitHub".
- Embed: "Give every customer their own analytics, without building it." Steps: Connect read-only, Model datasets and dashboards, Drop in the SDK. Tenant switcher above the dashboard. CTAs "Start free", "Read Embed docs".
- GitQL: "Branch, diff and merge your database like code." Engines: PostgreSQL, MySQL, SQL Server, Oracle. Steps: Snapshot the schema, Branch/diff/merge, Plan, apply and watch for drift. CTA: email waitlist "Join the GitQL beta".

4. PRICING
"Lineage is free and open source. GitQL is free during the beta." Embed plans (Starter highlighted):
- Free ₹0/mo: 2 dashboards, 50 monthly viewers, Noesis badge
- Starter ₹2,999/mo: 10 dashboards, 1,000 viewers, your branding
- Growth ₹9,999/mo: 50 dashboards, 10,000 viewers, white-label, audit logs
Comparison table, note "Pay by UPI; your workspace activates once payment is verified.", FAQ.

5. LAB
"What we are researching next." List with stage tags: Atlas (Research preview) property-market maps; Nook (Prototype) cloud for software with 1-10 users; Terra, Patchwire, Tandem (Design stage).

6. OPEN SOURCE
"Built in the open." Repo cards: noesis-lineage CLI, noesis-embed SDK, MCP servers, Claude skills. Each with licence tag, install command, GitHub link.

7. CHANGELOG
Timeline: mono dates left, product tag and notes right, filter chips by product.

8. ABOUT
Name story (Greek noesis, pure understanding) and the 5 principles.

9. CONTACT
Short note + form (Name, Email, Product select, Message, Send) with error and success states.
