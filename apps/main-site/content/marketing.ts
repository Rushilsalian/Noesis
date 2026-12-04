/** Marketing copy. Source of truth: purpose.md and approved specs. No metrics, customers or pricing. */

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
