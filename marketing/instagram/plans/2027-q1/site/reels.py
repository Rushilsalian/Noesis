FAM = {
    "studio": ("#6F9BFF", "Noesis"),
    "data": ("#6F9BFF", "Data"),
    "geo": ("#4FBFA4", "Geo"),
    "developer-ai": ("#F0A24A", "Developer & AI"),
    "cloud": ("#9D8BFF", "Cloud"),
}
PROD = {
    "lineage": ("Lineage", "data", "Live"),
    "embed": ("Embed", "data", "Live"),
    "atlas": ("Atlas", "geo", "Live"),
    "terra": ("Terra", "geo", "Early access"),
    "patchwire": ("Patchwire", "developer-ai", "Early access"),
    "tandem": ("Tandem", "developer-ai", "Early access"),
    "nook": ("Nook", "cloud", "Early access"),
}
A, E = '<span class="acc">', "</span>"


def hook(t, d=2.6): return {"t": "hook", "big": t, "d": d}
def text(k, big, sub="", d=3.0): return {"t": "text", "k": k, "big": big, "sub": sub, "d": d}
def steps(k, items, d=4.2): return {"t": "steps", "k": k, "items": items, "d": d}
def rows(k, items, d=3.6): return {"t": "rows", "k": k, "items": items, "d": d}
def end(cta, extra="", d=3.2): return {"t": "end", "cta": cta, "extra": extra, "d": d}


WAIT = "Join the waitlist · link in bio"
STUDIO_TAGS = "#productstudio #saas #buildinpublic"

REELS = [
    # ---------------- Tue 12-08
    dict(id="t1", day="2026-12-08", time="09:30", prod=None, fam="studio", title="Noesis is now a product studio",
         audio="Upbeat, cinematic build with a clear drop at about 3s (the '4 families' cut)",
         scenes=[
             hook(f"We're not {A}one product{E} anymore."),
             text("Noesis", f"Greek for grasping something {A}directly and clearly.{E}"),
             rows("4 families", [("data", "Data", "Understand your data"), ("geo", "Geo", "Understand places and markets"),
                                 ("developer-ai", "Developer & AI", "Keep code and agents reliable"), ("cloud", "Cloud", "Run small software simply")]),
             rows("7 products", [("data", "Lineage · Embed", "Live"), ("geo", "Atlas", "Live"), ("geo", "Terra", "Early access"),
                                 ("developer-ai", "Patchwire · Tandem", "Early access"), ("cloud", "Nook", "Early access")], d=4.0),
             text("One promise", f"Make something complex {A}clear, traceable and trustworthy.{E}"),
             end("All 7 · link in bio", "Clarity, built."),
         ],
         caption="""Noesis is now a product studio. Seven products, four families, one promise.

Noesis is Greek for grasping something directly and clearly. That's the test every product has to pass: make something complex clear, traceable and trustworthy.

Live today: Lineage (map a SQL Server database), Embed (dashboards inside your own SaaS) and Atlas (property markets on a map). In early access: Terra, Patchwire, Tandem and Nook.

Follow to see each one up close this week. All seven are linked in bio.

""" + STUDIO_TAGS),
    dict(id="t2", day="2026-12-08", time="13:30", prod="lineage", title="Nobody wants to open that stored procedure",
         audio="Lo-fi or chill beat, mid tempo",
         scenes=[
             hook(f"Nobody wants to open {A}that stored procedure.{E}"),
             text("The problem", f"Years of business logic. {A}Zero docs.{E}", "Every change is a risk."),
             steps("How it works", ["Scan your SQL Server from your own machine", "Open the map of tables, views and procs", "Click a proc: what it reads, writes, and its rules"]),
             text("Privacy", f"Nothing leaves {A}your machine.{E}", "No upload unless you run share."),
             end("Comment LINEAGE for the repo", "Open source"),
         ],
         caption="""Years of business logic live in stored procedures nobody fully understands. Lineage by Noesis maps them.

Scan your SQL Server from your own machine. Open the map of tables, views and stored procedures. Click any proc to see what it reads, what it writes and the business rules inside.

Nothing is uploaded unless you run the share command yourself. It's open source.

Comment LINEAGE and I'll DM you the repo.

#sqlserver #datalineage #dba"""),
    dict(id="t3", day="2026-12-08", time="21:30", prod="patchwire", title="An API you depend on just changed",
         audio="Tense build into a beat; cut on the drop at the 'How it works' scene",
         scenes=[
             hook(f"An API you depend on just shipped a {A}breaking change.{E}"),
             text("Usually", f"You find out from {A}production errors.{E}", "Then lose days to a mechanical migration."),
             steps("How it works", ["Watches each vendor's API spec and changelog", "Finds every affected call site in your TypeScript repos", "Writes the patch, runs the compiler and your tests, opens a PR"]),
             text("Guardrail", f"Pull requests only. {A}Never pushes{E} to your branches."),
             end(WAIT),
         ],
         caption="""Dependency bots bump the version number. They don't fix your code.

Patchwire by Noesis watches the API specs and changelogs of the vendors you depend on. When one ships a breaking change, it finds every affected call site in your TypeScript repos, writes a patch limited to those sites, checks it with the compiler and your own test suite, and opens a pull request with the changelog link and a confidence score.

Pull requests only. It never pushes to your branches.

It's in early access. Comment PATCHWIRE and I'll DM you the waitlist link.

#typescript #devtools #api"""),
    # ---------------- Wed 12-09
    dict(id="w1", day="2026-12-09", time="09:30", prod="embed", title="Dashboards inside your product",
         audio="Bright, upbeat pop or electronic",
         scenes=[
             hook(f"Your customers want dashboards {A}inside your product.{E}"),
             text("The catch", f"Building them takes {A}months.{E}"),
             steps("How it works", ["Connect Postgres, MySQL or SQL Server with a read-only user", "Build dashboards in a visual editor", "Drop in the React or web component"]),
             text("Tenant isolation", f"Each customer sees {A}only their own data.{E}", "Enforced server-side, on every query."),
             end("Start free · link in bio"),
         ],
         caption="""Your customers expect analytics inside the software they pay for. Building it yourself takes months.

Embed by Noesis connects to PostgreSQL, MySQL or SQL Server with a read-only user. You define datasets, build dashboards in a visual editor, and drop in a React component or a web component.

Each of your customers sees only their own data. The tenant filter comes from a signed token and is enforced server-side on every query.

Start free from the link in bio.

#saas #dashboards #embeddedanalytics"""),
    dict(id="w2", day="2026-12-09", time="13:30", prod="tandem", title="Agent work is single-player",
         audio="Chill electronic, steady groove",
         scenes=[
             hook(f"AI agent work is {A}single-player.{E}"),
             text("So teams", f"Paste transcripts into chat and {A}re-explain context.{E}"),
             steps("How it works", ["Start a session and share the link", "Everyone sees messages, tool calls and status live", "The driver steers, approves, and hands off in one click"]),
             text("Afterwards", f"Replay {A}the whole session.{E}", "Comment on any event."),
             end(WAIT),
         ],
         caption="""Agent work is single-player. Your teammate can't watch the run, can't correct it at step 4, and can't take it over when you log off.

Tandem by Noesis turns an agent session into a shared link. Everyone on it sees the agent's messages, tool calls and status live. The driver steers and approves actions, then hands the driver role to a teammate in 1 click. Replay the whole session later.

It's built for engineering teams of 5 to 50 running agent tasks every week. Bring your own model key. Early access: comment TANDEM and I'll DM you the waitlist link.

#aiagents #devtools #engineering"""),
    dict(id="w3", day="2026-12-09", time="21:30", prod=None, fam="studio", title="Your data stays yours",
         audio="Calm ambient or soft piano",
         scenes=[
             hook(f"One rule every Noesis product {A}follows.{E}"),
             text("Principle 1", f"Your data {A}stays yours.{E}"),
             rows("In practice", [("data", "Lineage", "Scans locally. No upload by default"), ("data", "Embed", "Connects with a read-only user"),
                                  ("cloud", "Nook", "Apps never receive database credentials")], d=4.2),
             text("And", f"No training on {A}customer data.{E}"),
             end("Follow for the other four", "Clarity, built."),
         ],
         caption="""One rule every Noesis product follows: your data stays yours.

Lineage scans your SQL Server from your own machine and uploads nothing by default. Embed connects to your database with a read-only user. Nook apps never receive database credentials at all. And no Noesis product trains on customer data.

That's principle one of five. Follow to see the rest.

""" + STUDIO_TAGS),
    # ---------------- Thu 12-10 (C1 auto 19:30)
    dict(id="h1", day="2026-12-10", time="09:30", prod="atlas", title="See a market before you commit",
         audio="Warm, cinematic, city-montage feel",
         scenes=[
             hook(f"Pricing a launch from {A}spreadsheets and broker opinions?{E}"),
             steps("How it works", ["Open a city and explore micro-markets on the map", "See registered projects, launches, supply and price trends", "Compare side by side, export for board and lender decks"]),
             text("Provenance", f"Every figure shows its {A}source and as-of date.{E}"),
             end("Request access · link in bio", "Mumbai Metropolitan Region first"),
         ],
         caption="""Land and pricing decisions still run on scattered public data, broker opinions and spreadsheets.

Atlas by Noesis puts a property market on a map. Explore micro-markets, see registered projects, launches, supply and price trends, then compare micro-markets side by side and export charts for board and lender decks.

Every figure carries its source and as-of date. We're starting with the Mumbai Metropolitan Region.

Request access from the link in bio.

#proptech #realestateindia #mumbairealestate"""),
    dict(id="h2", day="2026-12-10", time="13:30", prod="nook", title="Hosting for apps with 1 to 10 users",
         audio="Playful indie or lo-fi",
         scenes=[
             hook(f"You built an app for 6 people. Now wire up {A}5 services{E} to host it."),
             steps("With Nook", ["Describe the app in a short manifest", "Run one command: tables, email-code login, cron and email", "Your frontend deploys and goes live"]),
             text("Isolation", f"Apps never receive {A}database credentials.{E}", "Hard isolation between apps. Export anytime."),
             end(WAIT),
         ],
         caption="""AI tools made small custom apps cheap to write. Hosting is still priced and wired for big products.

Nook by Noesis is the cloud for software with one to ten users. Describe your app in a short manifest: name, tables, login mode. Run one command and Nook provisions isolated tables, email-code login for your users, scheduled jobs and email. Your frontend deploys and goes live.

Apps never receive database credentials, and you can export anytime.

Early access is open. Comment NOOK and I'll DM you the waitlist link.

#indiehackers #webdev #buildinpublic"""),
    # ---------------- Fri 12-11
    dict(id="f1", day="2026-12-11", time="09:30", prod="terra", title="Location data you can cite",
         audio="Minimal, focused electronic",
         scenes=[
             hook(f"Where did {A}that number{E} come from?"),
             text("The problem", f"Unknown licences. Stale versions. {A}No audit trail.{E}"),
             steps("How it works", ["Records source, licence, version and checksum for every dataset", "Layers appear on the Atlas map, flagged when stale", "Site scores cite the exact dataset versions"]),
             text("Licence gate", f"Restricted data is {A}never published.{E}"),
             end(WAIT, "Powers Atlas"),
         ],
         caption="""Site and valuation decisions often rest on stitched-together files with unknown licences, stale versions and no audit trail.

Terra by Noesis ingests open and client datasets and records the source, licence, version and checksum of each one. Its layers appear on the Atlas map and get flagged when they go stale. Suitability scores cite the exact dataset versions behind every number.

Restricted data is never published. Terra is in early access, with a pilot for one metro. Comment TERRA and I'll DM you the waitlist link.

#proptech #gis #realestate"""),
    dict(id="f2", day="2026-12-11", time="13:30", prod=None, fam="studio", title="Agents propose. People approve.",
         audio="Confident, steady beat",
         scenes=[
             hook(f"Agents propose. {A}People approve.{E}"),
             rows("Principle 3: human in control", [("developer-ai", "Patchwire", "Opens pull requests. Never pushes"),
                                                   ("developer-ai", "Tandem", "Only the driver approves tool actions")], d=4.0),
             text("And", f"Every AI call {A}logged.{E}"),
             end("Follow for principle 4", "Clarity, built."),
         ],
         caption="""Agents propose. People approve. That's principle three at Noesis.

Patchwire writes fixes for breaking API changes, but it only ever opens pull requests. It never pushes to your branches, and every AI call is logged. In Tandem, only the driver of a session can approve an agent's tool actions.

The agent does the work. A person signs it off.

""" + STUDIO_TAGS),
    dict(id="f3", day="2026-12-11", time="21:30", prod="lineage", title="Day 1 on a legacy SQL Server team",
         audio="Relatable/funny trending sound, short",
         scenes=[
             hook(f"Day 1 on a {A}legacy SQL Server{E} team."),
             text("The question", f"Which proc {A}writes this table?{E}"),
             text("Lineage", f"Search the table. See {A}every proc that reads or writes it.{E}"),
             text("Then", f"Export {A}one HTML file.{E}", "Send it to the next new hire."),
             end("Comment LINEAGE for the repo", "Open source"),
         ],
         caption="""Day one on a legacy SQL Server team: which stored procedure writes this table?

Lineage by Noesis answers that without reading every proc. Search for the table, click it, and see every stored procedure that reads it or writes it. Then export the map as one self-contained HTML file and hand it to the next new hire.

Open source, and the scan runs on your own machine.

Comment LINEAGE and I'll DM you the repo.

#sqlserver #tsql #datalineage"""),
    # ---------------- Sat 12-12 (R2 auto 18:30)
    dict(id="s1", day="2026-12-12", time="09:30", prod=None, fam="studio", title="How Noesis is organised",
         audio="Upbeat, rhythmic; one cut per family",
         scenes=[
             hook(f"How Noesis is {A}organised.{E}"),
             text("Data", f"Understand your data and {A}share it clearly.{E}", "Lineage · Embed", d=2.6),
             text("Geo", f"Understand {A}places and markets.{E}", "Atlas · Terra", d=2.6),
             text("Developer & AI", f"Keep code and agents {A}reliable, together.{E}", "Patchwire · Tandem", d=2.6),
             text("Cloud", f"Run small software {A}without the overhead.{E}", "Nook", d=2.6),
             end("All 7 · link in bio", "Clarity, built."),
         ],
         caption="""Four families, seven products.

Data: understand your data and share it clearly. That's Lineage and Embed.
Geo: understand places and markets. Atlas and Terra.
Developer & AI: keep code and agents reliable, together. Patchwire and Tandem.
Cloud: run small software without the overhead. Nook.

New products slot into a family. Save this as the map, and find all seven in bio.

""" + STUDIO_TAGS),
    dict(id="s2", day="2026-12-12", time="13:30", prod="embed", title="10,00,000, not 1,000,000",
         audio="Fun, punchy trending sound with a 'switch' moment",
         scenes=[
             hook(f"Your users read {A}10,00,000.{E}"),
             text("Your dashboard shows", '<s style="color:#8B95A5">1,000,000</s>', d=2.4),
             text("Embed", f"Lakh and crore formats, {A}built in.{E}"),
             text("Also", f"Fully themeable. {A}Your branding{E} on paid plans.", "React and web component SDK"),
             end("Start free · link in bio"),
         ],
         caption="""Your users in India read 10,00,000. Most dashboard tools show them 1,000,000.

Embed by Noesis formats numbers in lakh and crore out of the box. The React and web component SDK is fully themeable, and paid plans carry your branding, not ours.

Built for B2B SaaS teams in clinic, school, logistics, real-estate, HR and retail software.

Start free from the link in bio.

#saas #dashboards #embeddedanalytics"""),
    # ---------------- Sun 12-13
    dict(id="u1", day="2026-12-13", time="09:30", prod=None, fam="studio", title="Provenance by default",
         audio="Calm, minimal",
         scenes=[
             hook(f"Every number should link back to {A}its source.{E}"),
             rows("Principle 2: provenance by default", [("geo", "Atlas", "Source and as-of date on every figure"),
                                                         ("geo", "Terra", "Every layer versioned, with licence"),
                                                         ("developer-ai", "Patchwire", "Every PR links the changelog")], d=4.4),
             end("Follow for principle 4", "Clarity, built."),
         ],
         caption="""Principle two at Noesis: provenance by default. Every number, layer and change links back to its source.

In Atlas, every figure shows its source and as-of date. In Terra, every layer is versioned, with its source, licence and checksum recorded. In Patchwire, every pull request links the vendor changelog that caused it.

If you can't trace it, you can't defend it.

""" + STUDIO_TAGS),
    dict(id="u2", day="2026-12-13", time="13:30", prod="tandem", title="Take over an agent run",
         audio="Chill, mid tempo",
         scenes=[
             hook(f"Taking over a teammate's {A}agent run?{E}"),
             text("With Tandem", f"No transcript pasting. {A}No re-explaining.{E}"),
             text("Handoff", f"One click. {A}Full history.{E}"),
             text("Mid-task", f"Interrupt and {A}redirect.{E}", "Replay and comment later."),
             end(WAIT),
         ],
         caption="""Taking over a teammate's agent run usually means a pasted transcript and ten minutes of context.

In Tandem by Noesis, the session is shared. Hand the driver role to a teammate in one click, with the full history. Interrupt and redirect the agent mid-task. Replay the session later and comment on any event.

Guests verify their invited email, and only members see session events. Early access: comment TANDEM and I'll DM you the waitlist link.

#aiagents #devtools #engineering"""),
    dict(id="u3", day="2026-12-13", time="21:30", prod=None, fam="studio", title="Which should we ship first?",
         audio="Upbeat trending sound, quick cuts",
         scenes=[
             hook(f"4 products in early access. {A}Which first?{E}"),
             rows("Pick one", [("developer-ai", "Patchwire", "API breaks, fixed by pull request"), ("developer-ai", "Tandem", "AI agents, as a team"),
                               ("cloud", "Nook", "Small apps, one command"), ("geo", "Terra", "Location data you can cite")], d=4.6),
             end("Comment the name", "Waitlists in bio"),
         ],
         caption="""4 Noesis products are in early access, and we can't ship all 4 at once. Which one first?

Patchwire: an API you depend on changes, and it opens the fix as a pull request.
Tandem: your whole team watching and steering one AI agent run.
Nook: a small app with login and a database, live in 1 command.
Terra: location data where every number cites its dataset version.

Comment the name (PATCHWIRE, TANDEM, NOOK or TERRA) and I'll DM you that waitlist link.

""" + STUDIO_TAGS),
    # ---------------- Mon 12-14 (R3 auto 19:30)
    dict(id="m1", day="2026-12-14", time="09:30", prod="patchwire", title="AST, not text search",
         audio="Focused electronic, driving beat",
         scenes=[
             hook(f"Find-and-replace won't fix an {A}API migration.{E}"),
             text("Patchwire", f"Maps call sites from {A}the AST,{E} not text search."),
             text("Before the PR", f"Type-checks and runs {A}your test suite.{E}"),
             text("Access", f"Least privilege, {A}per repo.{E}", "GitHub App: you choose the repos."),
             end(WAIT),
         ],
         caption="""Find-and-replace won't fix an API migration.

Patchwire by Noesis maps every affected call site from the TypeScript AST, not a text search. It writes a patch limited to those sites, type-checks it and runs your own test suite before it opens a pull request.

Install it as a GitHub App and choose the repos. Access is least-privilege, per repo, and every AI call is logged.

Early access: comment PATCHWIRE and I'll DM you the waitlist link.

#typescript #devtools #api"""),
    dict(id="m2", day="2026-12-14", time="13:30", prod="nook", title="A small app's whole life",
         audio="Light, bouncy lo-fi",
         scenes=[
             hook(f"A small app's whole life, in {A}four CLI steps.{E}"),
             text("Nook CLI", f"init · provision · {A}deploy · destroy{E}"),
             text("Built in", f"Email-code login. {A}Cron. Email.{E}"),
             text("Dashboard", f"Status, usage, {A}backups and export.{E}"),
             end(WAIT),
         ],
         caption="""A small app's whole life in 4 CLI steps: init, provision, deploy, destroy.

Say you're building a leave tracker for a 6-person clinic. Nook by Noesis gives it isolated tables, email-code login for those 6 people, a nightly cron job and outbound email. The dashboard shows status, usage and backups, and you can export everything anytime.

It's built for solo builders, freelancers and small agencies shipping apps for 1 to 10 users.

Early access: comment NOOK and I'll DM you the waitlist link.

#indiehackers #webdev #buildinpublic"""),
]

AUTOMATED = [
    ("2026-12-11", "18:30", "C1 carousel", "One permission. Not sa."),
    ("2026-12-12", "18:30", "R2 reel", "Does it handle dynamic SQL?"),
    ("2026-12-14", "19:30", "R3 reel", "Nightly batch blast radius"),
    ("2026-12-16", "19:30", "C2 carousel", "4 T-SQL patterns that hide data flow"),
    ("2026-12-18", "19:30", "R4 reel", "Stop asking for sa"),
    ("2026-12-20", "18:30", "C3 carousel", "What's in lineage.json"),
    ("2026-12-21", "19:30", "R5 reel", "Is your proc the only documentation?"),
    ("2026-12-23", "19:30", "C4 carousel", "Inherited a SQL Server? Read it in this order"),
    ("2026-12-26", "18:30", "R6 reel", "Two commands, one HTML file"),
    ("2027-01-02", "18:30", "R8 reel", "Your laptop, your file"),
]
