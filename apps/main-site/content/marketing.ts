/** Marketing copy. Source of truth: purpose.md and approved launch specs. */

export type ProductStatus = 'available' | 'coming-soon' | 'early-access';

export type Product = {
  readonly slug: 'lineage' | 'embed' | 'atlas' | 'gitql';
  readonly name: string;
  readonly summary: string;
  readonly audience: string;
  readonly status: ProductStatus;
  readonly href: string;
};

export const mission = {
  headline: 'Turn complex data into clear, explorable visuals.',
  body: 'Noesis turns complex data into clear, explorable visuals, so people can understand systems, customers and markets without wading through raw tables, SQL or spreadsheets.',
  name: 'Noesis is Greek for "understanding" or "insight". Every product here exists to produce that.',
} as const;

export const problems = [
  'Teams inherit SQL Server estates that nobody can map.',
  'SaaS products need dashboards for their customers, and building them safely, with tenant isolation, is slow and risky.',
  'Property markets are scattered across sources that are hard to compare spatially.',
  'Schema changes reach production outside version control, so nobody can say what changed, when, or what is deployed where.',
] as const;

export const products: readonly Product[] = [
  {
    slug: 'lineage',
    name: 'Noesis Lineage',
    summary:
      'Open-source CLI and viewer that maps SQL Server tables and stored procedures and shows how data flows between them.',
    audience: 'Data engineers, DBAs, anyone inheriting a legacy database',
    status: 'available',
    href: '/lineage',
  },
  {
    slug: 'embed',
    name: 'Noesis Embed',
    summary: 'Embedded, multi-tenant dashboards that SaaS products drop into their own app.',
    audience: 'SaaS builders who want customer-facing analytics without building it',
    status: 'available',
    href: '/embed',
  },
  {
    slug: 'atlas',
    name: 'Noesis Atlas',
    summary: 'Real-estate market maps and trends.',
    audience: 'Buyers, investors, analysts',
    status: 'coming-soon',
    href: '/atlas',
  },
  {
    slug: 'gitql',
    name: 'GitQL',
    summary:
      'Git-style version control for database schemas across PostgreSQL, MySQL, SQL Server and Oracle: commit, diff, branch, merge, plan and apply.',
    audience: 'Database teams and platform engineers who ship schema changes',
    status: 'early-access',
    href: '/gitql',
  },
];

export const principles = [
  {
    title: 'Trust first',
    body: 'Customer data access is read-only. Tenant isolation is enforced server-side. Lineage never uploads anything unless the user explicitly shares.',
  },
  {
    title: 'Clarity over volume',
    body: "A visual should answer a question. If it doesn't, it doesn't ship.",
  },
  {
    title: 'Open where it helps adoption',
    body: 'Lineage and the Embed SDK are open source. Hosted and multi-tenant services are the product.',
  },
  {
    title: 'Licensed data only',
    body: 'Atlas ingests a source only after its terms are recorded and permit the use.',
  },
  {
    title: 'Small and boring infrastructure',
    body: 'Vercel, Supabase, one shared database with prefixed objects. No servers to babysit.',
  },
  {
    title: 'Secrets stay out',
    body: 'Nothing sensitive in code, logs or the repo.',
  },
] as const;

export const notList = [
  'Not a general-purpose BI tool competing on breadth.',
  "Not a data broker. We don't sell or resell customer data.",
  'Not a tool that writes to customer databases.',
] as const;

export const fit =
  'The products share one visual language but solve different problems, and each can stand alone. Lineage, Embed and Atlas share one stack so a fix in one benefits all; GitQL ships as a single command-line binary.';

export const lineagePage = {
  title: 'Noesis Lineage',
  description:
    'Open-source CLI and viewer that maps SQL Server tables and stored procedures and shows how data flows between them.',
  lead: 'Open-source CLI and viewer that maps SQL Server tables and stored procedures and shows how data flows between them.',
  points: [
    'Scans tables and stored procedures and writes a lineage file you can open in the viewer.',
    'Lineage never uploads anything unless you run an explicit share command.',
    'The viewer opens a local file in your browser; the file stays on your machine.',
    'Open source under Apache-2.0.',
  ],
  install: 'Install from GitHub. The repository README has the current install steps for the CLI.',
} as const;

export const embedPage = {
  title: 'Noesis Embed',
  description:
    'Embedded, multi-tenant dashboards that SaaS products drop into their own app, with tenant isolation enforced server-side.',
  lead: 'Embedded, multi-tenant dashboards that SaaS products drop into their own app, without building customer-facing analytics from scratch.',
  points: [
    'Your server mints a short-lived embed token. The tenant comes only from that verified token.',
    'The tenant filter is injected server-side, so a browser cannot ask for another tenant.',
    'Customer data access is read-only.',
    'Drop in a React component or a web component. The SDK is open source under Apache-2.0.',
  ],
  install: 'Install from GitHub. The repository README links the SDK package and its setup steps.',
} as const;

export const atlasPage = {
  title: 'Noesis Atlas',
  description: 'Real-estate market maps and trends for buyers, investors and analysts.',
  lead: 'Real-estate market maps and trends. Property markets are scattered across sources that are hard to compare spatially; Atlas is being built to make them comparable on a map.',
  licence: 'Atlas ingests a source only after its terms are recorded and permit the use.',
} as const;

export const gitqlPage = {
  title: 'GitQL',
  description:
    'Git-style version control for database schemas across PostgreSQL, MySQL, SQL Server and Oracle.',
  lead: 'GitQL brings the Git workflow to database schemas. Commit what the schema is, review a semantic diff, branch and merge, and let GitQL work out the migration, with a plan and a risk report before anything runs.',
  points: [
    'Reads the live catalog and stores each object (tables, views, routines, triggers, sequences, types, roles, grants and settings) as its own canonical file in a Git repository.',
    'Semantic diffs at column, constraint and routine-body level, with likely renames detected.',
    'Branches can get their own database, and merges are three-way with per-object conflict detection.',
    'plan shows the migration SQL and a risk report without touching the database; apply takes a lock and records every deployment in a ledger.',
    'drift compares a live database with the commit deployed to it; lint flags risky changes such as drops, NOT NULL columns without defaults and blocking index builds.',
  ],
  engines: ['PostgreSQL', 'MySQL', 'SQL Server', 'Oracle'],
  engineNote:
    'Each engine plugs in through the same adapter, so commands behave the same everywhere. convert translates a schema from one engine to another and reports what cannot be carried over.',
  team: 'gitql server start runs a team server with a web UI: a fleet dashboard with drift indicators, a schema browser, a diff viewer, plan approvals bound to a hash of the reviewed plan, and an audit timeline. A remote agent runs jobs next to private databases.',
  access:
    'GitQL is in early access and not publicly released yet. Get in touch if you would like to try it.',
} as const;

export const aboutPage = {
  title: 'About',
  description: 'Why Noesis exists, what we build and what we are not.',
  lead: mission.body,
  why: 'Useful data is usually locked inside databases, legacy stored procedures and dense reports. Each of our products takes one kind of hard-to-read data and makes it visible.',
  openSource: 'Noesis Lineage and the Noesis Embed SDK are open source under Apache-2.0.',
} as const;

export const contactPage = {
  title: 'Contact',
  description: 'Get in touch about Noesis Lineage, Embed, Atlas or GitQL.',
  lead: 'Questions about Lineage, Embed, Atlas or GitQL? Reach us here.',
  note: 'Nothing you do on this page is sent to or stored by Noesis.',
} as const;

/* ------------------------------------------------------------------------------------------------
 * Redesign (Phase 4.5) copy. Every line is traceable to Overview.md or the repo.
 * ---------------------------------------------------------------------------------------------- */

/** Home hero. Tagline from Overview.md ("See your data clearly"). */
export const hero = {
  eyebrow: 'Lineage · Embed · Atlas · GitQL',
  headlineLead: 'See your data',
  headlineAccent: 'clearly.',
  body: 'Noesis turns complex data into clear, explorable visuals: what your legacy database really does, what your customers’ numbers look like, and where a property market is heading.',
} as const;

/** Proof figures: counted facts about the products (Overview.md, docs/specs). */
export const proofFigures = [
  { value: 1, label: 'command maps a SQL Server database', product: 'Lineage' },
  { value: 3, label: 'databases Embed connects to read-only', product: 'Embed' },
  { value: 2, label: 'ways to embed: React or web component', product: 'Embed' },
  { value: 4, label: 'engines under one GitQL workflow', product: 'GitQL' },
] as const;

/** Verifiable facts only (spec section 5.1): licence and the published SDK package. */
export const proofFacts = [
  'Lineage CLI and Embed SDK under Apache-2.0',
  'noesis-embed published on npm',
  'Lineage runs on your machine; nothing is sent to us',
] as const;

export type Feature = { readonly icon: string; readonly title: string; readonly body: string };

export const lineageFeatures: readonly Feature[] = [
  { icon: 'terminal', title: 'One command', body: 'Run one command against your database. Nothing is sent to us.' },
  { icon: 'network', title: 'An interactive map', body: 'Tables, views and stored procedures, and how data flows between them.' },
  { icon: 'file-search', title: 'Business rules, surfaced', body: 'Click any procedure to see the tables it reads and writes and the filters and joins inside it.' },
  { icon: 'share', title: 'Search, filter, share', body: 'Search, filter by schema and export the map. Optionally share a read-only link with your team.' },
];

export const lineageSteps = [
  { title: 'Scan', body: 'The CLI reads the catalog views of your database, read-only, and parses each module.' },
  { title: 'Open', body: 'Open the lineage file in the viewer. The file stays on your machine.' },
  { title: 'Share, if you choose', body: 'Lineage never uploads anything unless you run an explicit share command.' },
] as const;

export const embedFeatures: readonly Feature[] = [
  { icon: 'database', title: 'Connect read-only', body: 'PostgreSQL, MySQL or SQL Server, with a read-only user.' },
  { icon: 'layers', title: 'Define datasets once', body: 'Pick the table, its measures and dimensions, and the column that separates one customer from another.' },
  { icon: 'layout-dashboard', title: 'Build visually', body: 'Build dashboards in a visual editor, then add them to your app with a few lines of code.' },
  { icon: 'shield-check', title: 'Every customer isolated', body: 'The tenant filter comes only from a verified embed token and is applied server-side on every query.' },
  { icon: 'palette', title: 'Your brand', body: 'Your branding and your colours, with no “powered by” badge on paid plans.' },
  { icon: 'code', title: 'Open-source SDK', body: 'A React component or a web component, open source under Apache-2.0.' },
];

export const embedSteps = [
  { title: 'Connect', body: 'Add your database with a read-only user.' },
  { title: 'Model and build', body: 'Define a dataset with its tenant column, then build a dashboard.' },
  { title: 'Embed', body: 'Your server mints a short-lived token; the SDK renders the dashboard in your app.' },
] as const;

export const atlasFeatures: readonly Feature[] = [
  { icon: 'map', title: 'Micro-market map', body: 'OpenStreetMap urban fabric, transit corridors, and construction activity across 39 MMR micro-markets.' },
  { icon: 'trending-up', title: 'Price trends', body: 'Official Mumbai house price indices and quarterly trends sourced from data.gov.in.' },
  { icon: 'columns-2', title: 'Side by side', body: 'Compare micro-markets side by side and export CSV datasets and charts with attributions.' },
  { icon: 'badge-check', title: 'Sources shown', body: 'Every number shows its open-data source key (osm ODbL 1.0, data_gov_in GODL) and date.' },
];

export const atlasAudience =
  'Developers planning land purchases and launches, lenders assessing projects, channel partners and investors.';
export const atlasLaunch = 'Launching first with the Mumbai Metropolitan Region.';

export const gitqlFeatures: readonly Feature[] = [
  { icon: 'git-commit-horizontal', title: 'Commit the schema', body: 'Each object is stored as its own canonical file in a Git repository.' },
  { icon: 'git-compare', title: 'Semantic diffs', body: 'Column, constraint and routine-body level, with likely renames detected.' },
  { icon: 'git-merge', title: 'Branch and merge', body: 'Branches can get their own database; merges are three-way with per-object conflicts.' },
  { icon: 'clipboard-check', title: 'Plan before apply', body: 'Migration SQL and a risk report first; apply takes a lock and records every deployment.' },
];

export const trust = [
  { icon: 'hard-drive', title: 'Your data stays yours', body: 'Lineage runs on your machine. Embed connects with read-only access and never stores your raw data beyond short-lived caches.' },
  { icon: 'users', title: 'Every customer isolated', body: 'Embed applies your customer filter on every query, server-side.' },
  { icon: 'key-round', title: 'Encrypted credentials', body: 'Datasource credentials are encrypted, with full audit logs.' },
  { icon: 'book-open-check', title: 'Sources shown', body: 'Atlas shows where every figure comes from, and ingests a source only after its terms permit the use.' },
] as const;

export type Plan = {
  readonly name: string;
  readonly priceLabel: string;
  readonly tagline: string;
  readonly features: readonly string[];
  readonly cta: { readonly label: string; readonly kind: 'console' | 'contact' };
  readonly featured?: boolean;
};

/** Launch plans synced with packages/shared PLAN_DEFINITIONS (INR monthly). */
export const plans: readonly Plan[] = [
  {
    name: 'Free',
    priceLabel: '₹0 / month',
    tagline: 'For developers mapping a database or building an integration.',
    features: [
      'Noesis Lineage CLI and viewer, free and open source (Apache-2.0)',
      'Up to 2 published dashboards and 50 monthly active viewers',
      'Embed SDK under Apache-2.0 with Powered by Noesis badge',
    ],
    cta: { label: 'Start free', kind: 'console' },
  },
  {
    name: 'Embed Starter',
    priceLabel: '₹2,999 / month',
    tagline: 'Customer-facing dashboards with your branding for early-stage SaaS.',
    features: [
      'Up to 10 published dashboards and 1,000 monthly active viewers',
      'Your branding and colours, no “powered by” badge',
      'Server-side tenant isolation on every query',
      'Read-only connections to PostgreSQL, MySQL or SQL Server',
    ],
    cta: { label: 'Start Starter', kind: 'console' },
    featured: true,
  },
  {
    name: 'Embed Growth',
    priceLabel: '₹9,999 / month',
    tagline: 'High-volume embedded analytics across multi-tenant production apps.',
    features: [
      'Up to 50 published dashboards and 10,000 monthly active viewers',
      'White-label embed delivery with custom themes and Indian notation',
      'Encrypted credentials and full workspace audit logs',
    ],
    cta: { label: 'Start Growth', kind: 'console' },
  },
  {
    name: 'Atlas MMR',
    priceLabel: '₹4,999 / month',
    tagline: 'Mumbai Metropolitan Region micro-market intelligence on open-source data.',
    features: [
      'Full access to 39 MMR micro-markets (OpenStreetMap & data.gov.in)',
      'Amenity proximity, transit access, construction signals, and HPI trends',
      'CSV exports with verified source attribution',
    ],
    cta: { label: 'Subscribe to Atlas', kind: 'console' },
  },
  {
    name: 'Noesis Suite',
    priceLabel: '₹12,999 / month',
    tagline: 'Embed Growth and Noesis Atlas MMR in one workspace subscription.',
    features: [
      'Up to 50 published dashboards and 10,000 monthly active viewers',
      'White-label embedded dashboards + full Atlas MMR access',
      'Razorpay INR billing with instant workspace activation',
    ],
    cta: { label: 'Start Suite', kind: 'console' },
  },
];

export const plansNote = 'All paid workspace plans are billed monthly in INR via Razorpay. Talk to us for enterprise or GitQL early access.';
