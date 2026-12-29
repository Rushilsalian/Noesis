import type { FaqEntry, SourceRef } from '../../lib/assistant/schemas';
import { anchorSlug } from './anchors';

/**
 * Curated FAQ for the Ask Noesis assistant. Every answer restates copy that is already on the site
 * (product pages, /pricing, /open-source, /lab, /about, llms.txt) and links to where it lives.
 * No prices or amounts here: pricing answers point at /pricing.
 */

const lineage = (anchor: string | null, title: string): SourceRef => ({ url: '/products/lineage', anchor, title });
const embed = (anchor: string | null, title: string): SourceRef => ({ url: '/products/embed', anchor, title });
const gitql = (anchor: string | null, title: string): SourceRef => ({ url: '/products/gitql', anchor, title });
const feature = (title: string): string => `feature-${anchorSlug(title)}`;
const faq = (question: string): string => `faq-${anchorSlug(question)}`;

const OPEN_SOURCE: SourceRef = { url: '/open-source', anchor: 'principles', title: 'Open source' };
const ABOUT: SourceRef = { url: '/about', anchor: 'meaning', title: 'About Noesis' };

export const faqEntries: readonly FaqEntry[] = [
  // ---- Lineage ----
  {
    id: 'lineage-what-is',
    questions: [
      'What is Lineage?',
      'What does Lineage by Noesis do?',
      'How do I map my database stored procedures?',
      'Can I see how my tables, views and procedures connect?',
    ],
    answer:
      'Lineage by Noesis is an open-source (Apache-2.0) CLI and viewer that maps SQL Server and PostgreSQL tables, views and stored procedures, down to column level. It runs locally and uploads nothing unless you run the explicit share command. It includes a local MCP server and a Claude skill.',
    source: lineage('problem', 'Lineage by Noesis'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-databases',
    questions: [
      'Which databases does Lineage support?',
      'Does Lineage work with SQL Server?',
      'Does Lineage support PostgreSQL?',
      'Can Lineage scan MySQL or Oracle?',
    ],
    answer:
      'Lineage scans SQL Server (T-SQL) and PostgreSQL: tables, views, functions and stored procedures, with how they depend on one another.',
    source: lineage('how-it-works', 'How Lineage works'),
    product: 'lineage',
  },
  {
    id: 'lineage-upload',
    questions: [
      'Does Lineage upload my data?',
      'Does Lineage send my schema or credentials to Noesis?',
      'Is Lineage safe to run on a production database?',
      'Does Lineage run locally?',
      'Do my database credentials stay on my own machine?',
    ],
    answer:
      'No. Lineage scans catalog views and module definitions locally, without sending credentials or schemas to Noesis. The only command that uploads is the explicit share command; it asks before uploading, and reports are private unless you choose unlisted or public.',
    source: lineage(feature('Local scan, no upload by default'), 'Local scan, no upload by default'),
    product: 'lineage',
  },
  {
    id: 'lineage-install',
    questions: [
      'How do I install Lineage?',
      'How do I run the Lineage CLI?',
      'What do I need to run noesis-lineage?',
      'How do I install noesis-lineage with uvx, pipx or pip?',
    ],
    answer:
      'The easiest way is uv: install it, then run Lineage straight from PyPI with uvx, or install it once with uv tool install. uv downloads a suitable Python when it needs one; with pipx or pip you need Python 3.12 or newer. For SQL Server, also install Microsoft ODBC Driver 18 for SQL Server and use the mssql extra. The install helper has the exact commands for your system.',
    source: lineage('get-started-install', 'Lineage: Install'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-sql-server-scan',
    questions: [
      'How do I scan SQL Server with Lineage?',
      'What login does a Lineage SQL Server scan need?',
      'Can Lineage use Windows authentication?',
      'Where do I put my SQL Server password?',
      'Do I need admin rights on the server to run a scan?',
      'Why does the Lineage scan say login failed when SSMS connects?',
    ],
    answer:
      'A scan covers one database per run. Use the server name exactly as you type it in SSMS. Any login that can see the objects works: the scan only reads catalog views and never touches your data. Put the password in NOESIS_MSSQL_PASSWORD in the same terminal before the scan; the install helper has the command for each shell. Pasting into the hidden password prompt can change the password and fail the login.',
    source: lineage('get-started-scan-sql-server', 'Lineage: Scan SQL Server'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-postgres-scan',
    questions: [
      'How do I scan PostgreSQL with Lineage?',
      'Is the Lineage PostgreSQL scan read-only?',
      'Where do I put my PostgreSQL password for Lineage?',
    ],
    answer:
      'Use the scan command with the postgres dialect. The session runs as READ ONLY. Put the password in NOESIS_PG_PASSWORD in the same terminal before the scan; the install helper has the command for each shell.',
    source: lineage('get-started-scan-postgres', 'Lineage: Scan PostgreSQL'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-view-map',
    questions: [
      'How do I view the Lineage map?',
      'How do I open lineage.json?',
      'Can I view a lineage graph offline?',
      'Where do I look at the diagram after the scan finishes?',
    ],
    answer:
      'Render a single offline HTML file with the render command, or drop the JSON onto the hosted viewer. Neither uploads anything. Zoom in to read names, hover a block to see it while zoomed out, and click any object for what it reads, writes and calls.',
    source: lineage('get-started-view', 'Lineage: View the map'),
    product: 'lineage',
  },
  {
    id: 'lineage-er-diagram',
    questions: [
      'How do I see an ER diagram of my database?',
      'Does Lineage make entity-relationship diagrams?',
      'Can I get an ERD from SQL Server or PostgreSQL?',
      'Can Lineage show primary keys and foreign keys?',
      'Why does my ER diagram have no relationships or primary keys?',
    ],
    answer:
      'Scan your database, open lineage.json in the hosted viewer at lineage.usenoesis.dev and click ER diagram. The file stays in your browser. If no foreign keys are declared, dashed links are inferred from column names and types. Primary keys need a scan from CLI 0.4.0 or later, which also adds the ER diagram to the offline HTML file.',
    source: lineage(feature('ER diagram from an existing database'), 'ER diagram from an existing database'),
    product: 'lineage',
  },
  {
    id: 'lineage-hosted-viewer',
    questions: [
      'What is the hosted Lineage viewer?',
      'Is there a Lineage web app?',
      'Do I have to install anything to view a lineage file?',
      'Can I explore a schema map in the browser without a local install?',
    ],
    answer:
      'The local CLI scan produces a portable lineage.json or a self-contained HTML viewer file. The hosted viewer at lineage.usenoesis.dev opens those files directly in your browser without uploading them. The Lineage app has a free tier; see Pricing.',
    source: lineage(null, 'Lineage by Noesis'),
    product: 'lineage',
  },
  {
    id: 'lineage-impact',
    questions: [
      'How do I see what breaks if I change a column?',
      'Does Lineage do impact analysis?',
      'Can I trace where a column comes from?',
    ],
    answer:
      'Trace any table or column downstream to see what breaks, or upstream to see where its data comes from. The impact command works offline on your lineage file.',
    source: lineage(feature('Column-level impact analysis'), 'Column-level impact analysis'),
    product: 'lineage',
  },
  {
    id: 'lineage-business-rules',
    questions: [
      'Does Lineage show the business rules in stored procedures?',
      'Can Lineage extract joins and filters from procedures?',
    ],
    answer:
      'Yes. Lineage surfaces WHERE filters, joins and aggregations inside each stored procedure, and shows what each one reads, writes and calls.',
    source: lineage(feature('Business rules extracted per procedure'), 'Business rules extracted per procedure'),
    product: 'lineage',
  },
  {
    id: 'lineage-permissions',
    questions: [
      'Is Lineage read-only?',
      'Will Lineage change my database?',
      'What access does Lineage need?',
      'What permissions does a scan need on my database?',
    ],
    answer:
      'Lineage does read-only catalog inspection. The scan only reads catalog views and never touches your data, and the PostgreSQL session runs as READ ONLY. For SQL Server, any login that can see the objects works.',
    source: lineage('audience-trust', 'Lineage: trust guarantees'),
    product: 'lineage',
  },
  {
    id: 'lineage-share',
    questions: [
      'How do I share a Lineage report?',
      'What does the Lineage share command do?',
      'Can I share a link to my lineage map?',
    ],
    answer:
      'Sharing is optional and the only command that uploads. Sign in once with login, then run share. It asks before uploading, and reports are private unless you choose unlisted or public. logout removes the stored token.',
    source: lineage('get-started-share', 'Lineage: Share a link'),
    product: 'lineage',
  },
  {
    id: 'lineage-odbc',
    questions: ['Do I need an ODBC driver for Lineage?', 'Lineage says the SQL Server driver is missing'],
    answer:
      'For SQL Server, install Microsoft ODBC Driver 18 for SQL Server, and install Lineage with the mssql extra. PostgreSQL scans need no extra driver.',
    source: lineage('get-started-install', 'Lineage: Install'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-python-version',
    questions: ['What Python version does Lineage need?', 'Does Lineage work on Python 3.11?'],
    answer:
      'Lineage needs Python 3.12 or newer. If you use uv, you do not have to install Python yourself: uv downloads a suitable version when it needs one. With pipx or pip, install Python 3.12 or newer first.',
    source: lineage('get-started-install', 'Lineage: Install'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-update',
    questions: [
      'How do I update Lineage to the latest version?',
      'How do I uninstall noesis-lineage?',
      'Why does uvx run an old version of Lineage?',
    ],
    answer:
      'With uvx, add --refresh once to fetch the latest version. If you installed it, run uv tool upgrade noesis-lineage, or pipx upgrade noesis-lineage. To remove it, run uv tool uninstall noesis-lineage, or pipx uninstall noesis-lineage.',
    source: lineage('get-started-install', 'Lineage: Install'),
    product: 'lineage',
  },
  {
    id: 'lineage-large-database',
    questions: [
      'Can Lineage scan a very large database?',
      'The Lineage scan times out on a big database',
      'Lineage stops because there are too many objects',
    ],
    answer:
      'Yes. Add --timeout 300 --max-objects 200000 to the end of the scan command to give each catalog query more time and allow more objects. To map only part of the database, add --schema with a schema name; you can repeat it.',
    source: lineage('get-started-scan-sql-server', 'Lineage: Scan SQL Server'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-mcp',
    questions: [
      'What is the Lineage MCP server?',
      'Can I use Lineage with Claude Code?',
      'Can AI agents read my database map?',
      'Does the Lineage MCP server upload anything?',
      'How do I set up the Lineage MCP server?',
    ],
    answer:
      'The Lineage MCP server gives Claude Code and other AI agents the map of your database before they write a migration. It runs locally over stdio, uploads nothing, and has no share tool, so an agent cannot upload your schema. You need uv and a lineage.json from a scan; the install helper has the steps for Claude Code, Claude Desktop and VS Code.',
    source: lineage(feature('MCP server and Claude skill'), 'MCP server and Claude skill'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-claude-skill',
    questions: ['Is there a Claude skill for Lineage?', 'How do I use Lineage with Claude?'],
    answer:
      'Yes. Lineage ships a Claude skill alongside the MCP server, so Claude Code and other AI agents get the map of your database before they write a migration. Both run locally and upload nothing.',
    source: lineage(feature('MCP server and Claude skill'), 'MCP server and Claude skill'),
    product: 'lineage',
    action: { kind: 'install', product: 'lineage' },
  },
  {
    id: 'lineage-audience',
    questions: ['Who is Lineage for?', 'Is Lineage useful for audits and migrations?'],
    answer:
      'Developers, data engineers and IT teams on SQL Server or PostgreSQL, and consultants doing audits and migrations.',
    source: lineage('audience-trust', 'Lineage: who it is for'),
    product: 'lineage',
  },
  {
    id: 'lineage-open-source',
    questions: [
      'Is Lineage open source?',
      'What licence is Lineage under?',
      'Is the Lineage CLI free?',
      'Can I read the Lineage source code?',
      'Which licence applies if I use Lineage at work?',
    ],
    answer:
      'The Lineage CLI, local viewer and MCP server are free and open source under the Apache-2.0 licence, and every open-source package is available on GitHub so you can inspect, audit and run it.',
    source: OPEN_SOURCE,
    product: 'lineage',
  },
  {
    id: 'lineage-pricing',
    questions: [
      'How much does Lineage cost?',
      'Is Lineage free?',
      'Does Lineage have paid plans?',
      'Can I use Lineage without paying anything?',
    ],
    answer:
      'The Lineage CLI, local viewer, MCP server and VS Code extension are free and open source under Apache-2.0. The Lineage app at lineage.usenoesis.dev has a free tier (3 hosted scans a month on 1 datasource) and paid Pro and Team plans, paid in INR via UPI. See the Pricing page for the prices.',
    source: { url: '/pricing', anchor: 'pricing-lineage', title: 'Pricing: Lineage' },
    product: 'lineage',
  },

  // ---- Embed ----
  {
    id: 'embed-what-is',
    questions: [
      'What is Embed?',
      'What does Embed by Noesis do?',
      'How do I add dashboards to my SaaS product?',
      'Can I show analytics to my customers inside my app?',
    ],
    answer:
      'Embed by Noesis lets B2B SaaS teams ship customer-facing analytics. You connect a read-only database, define datasets and build dashboards in a visual editor, then drop in the SDK so each of your customers sees only their own data.',
    source: embed('problem', 'Embed by Noesis'),
    product: 'embed',
    action: { kind: 'install', product: 'embed' },
  },
  {
    id: 'embed-how-it-works',
    questions: ['How does Embed work?', 'What are the steps to set up Embed?'],
    answer:
      'Three steps. Connect your database with a read-only user. Define datasets with a tenant column and build dashboards in a visual editor. Render the React component or web component; each customer sees only their own data, enforced on every query.',
    source: embed('how-it-works', 'How Embed works'),
    product: 'embed',
    action: { kind: 'install', product: 'embed' },
  },
  {
    id: 'embed-databases',
    questions: [
      'Which databases does Embed support?',
      'Can Embed connect to PostgreSQL, MySQL or SQL Server?',
      'Does Embed work with BigQuery or Snowflake?',
    ],
    answer:
      'Embed connects to PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake and ClickHouse, using a read-only user.',
    source: embed('how-it-works', 'How Embed works'),
    product: 'embed',
  },
  {
    id: 'embed-tenant-isolation',
    questions: [
      'How does Embed isolate customer data?',
      "Can one customer see another customer's data in Embed?",
      'How does Embed handle multi-tenancy?',
      'Where does the tenant filter come from?',
      'What stops a customer from altering a request to see another tenant?',
    ],
    answer:
      'Your server mints a short-lived signed token, and the tenant filter is injected server-side on every query. Isolation is enforced from verified tokens, not from anything the browser sends, so each of your customers sees only their own data.',
    source: embed(feature('Server-side tenant isolation'), 'Server-side tenant isolation'),
    product: 'embed',
  },
  {
    id: 'embed-read-only',
    questions: ['Does Embed write to my database?', 'Is Embed read-only?', 'How does Embed protect my database?'],
    answer:
      'Embed uses read-only customer database connections with statement timeouts and row caps. Datasource credentials are encrypted and workspace audit logs record activity.',
    source: embed('audience-trust', 'Embed: trust guarantees'),
    product: 'embed',
  },
  {
    id: 'embed-install',
    questions: [
      'How do I install the Embed SDK?',
      'How do I add Embed to my React app?',
      'Is there a web component for Embed?',
      'How do I get a token for an Embed dashboard?',
    ],
    answer:
      'Install the open-source noesis-embed SDK: a React component or a web component. Your server mints a short-lived embed token with your workspace API key, and your frontend renders the dashboard with it. First publish a dashboard, create an API key and add your site to Allowed origins in the console. The install helper has the exact steps.',
    source: embed(feature('React and web component SDK'), 'React and web component SDK'),
    product: 'embed',
    action: { kind: 'install', product: 'embed' },
  },
  {
    id: 'embed-sdk-open-source',
    questions: ['Is the Embed SDK open source?', 'What licence is noesis-embed?'],
    answer:
      'Yes. The noesis-embed React and web component SDK is open source under Apache-2.0, so you can inspect every token and request. It is themeable with CSS custom properties.',
    source: OPEN_SOURCE,
    product: 'embed',
  },
  {
    id: 'embed-limits-caching',
    questions: [
      'Does Embed cache queries?',
      'Are there query timeouts and row limits in Embed?',
      'Will Embed dashboards overload my live production database?',
      'How does Embed limit the load it puts on my database?',
    ],
    answer:
      'Embed runs queries read-only with query timeouts and row caps, caches results, and keeps workspace audit logs.',
    source: embed(feature('Caching, row limits and audit logs'), 'Caching, row limits and audit logs'),
    product: 'embed',
  },
  {
    id: 'embed-reports',
    questions: ['Can Embed email dashboards on a schedule?', 'Does Embed have scheduled reports?'],
    answer: 'Yes. Embed sends dashboards to up to 20 recipients on a schedule, with every delivery logged.',
    source: embed(feature('Scheduled email reports'), 'Scheduled email reports'),
    product: 'embed',
  },
  {
    id: 'embed-mcp-skill',
    questions: ['Is there an Embed MCP server or Claude skill?', 'Can Claude set up Embed for me?'],
    answer:
      'Yes. The Embed Claude skill and MCP server let coding agents write the token route and client component, mint short-lived test tokens and run the go-live checklist.',
    source: embed(feature('Claude skill and MCP server'), 'Claude skill and MCP server'),
    product: 'embed',
    action: { kind: 'install', product: 'embed' },
  },
  {
    id: 'embed-pricing',
    questions: [
      'How much does Embed cost?',
      'Does Embed have a free plan?',
      'What are the Embed plans?',
      'Can I try Embed without paying?',
    ],
    answer:
      'Embed starts with a free development workspace, then Starter and Growth plans. They are priced monthly in INR. See the Pricing page for the current plans and what each includes.',
    source: { url: '/pricing', anchor: 'pricing-embed', title: 'Pricing: Embed' },
    product: 'embed',
  },
  {
    id: 'embed-payment',
    questions: [
      'How do I pay for Embed?',
      'Do you accept UPI?',
      'How does billing work for a paid workspace?',
      'What payment methods do you support?',
      'Can I pay by card or bank transfer?',
    ],
    answer:
      'Workspace plans are paid in INR via UPI. Scan the UPI QR in your workspace console, upload your 12-digit UTR proof, and receive confirmation by email. Verification is manual.',
    source: { url: '/pricing', anchor: 'pricing-title', title: 'Pricing' },
    product: 'embed',
  },

  {
    id: 'embed-branding',
    questions: [
      'Can I put my own branding on Embed dashboards?',
      'Can I remove the Powered by Noesis badge?',
      'Does Embed support white-label dashboards?',
      'Can I match the dashboards to my own colours and theme?',
    ],
    answer:
      'Yes, on paid plans: dashboards are styled to match your product with white-label delivery. The SDK is themeable with CSS custom properties. The free plan shows the Powered by Noesis badge; the paid plans list your branding and colours without it.',
    source: embed(feature('Your branding on paid plans'), 'Your branding on paid plans'),
    product: 'embed',
  },

  // ---- GitQL ----
  {
    id: 'gitql-what-is',
    questions: [
      'What is GitQL?',
      'What does GitQL by Noesis do?',
      'Can I version control my database schema?',
      'Is there Git for databases?',
      'Can I review schema changes like code?',
    ],
    answer:
      'GitQL by Noesis brings branches, commits, diffs and merges to relational databases: Git-style version control for your schema. It is in Beta.',
    source: gitql('problem', 'GitQL by Noesis'),
    product: 'gitql',
  },
  {
    id: 'gitql-engines',
    questions: ['Which databases does GitQL support?', 'Does GitQL work with MySQL, SQL Server or Oracle?'],
    answer: 'PostgreSQL, MySQL, SQL Server and Oracle, with the same commands on each.',
    source: gitql(feature('Four engines, one workflow'), 'Four engines, one workflow'),
    product: 'gitql',
  },
  {
    id: 'gitql-beta-access',
    questions: [
      'How do I get access to the GitQL beta?',
      'How do I join the GitQL waitlist?',
      'Is GitQL available yet?',
      'Can I try GitQL right now or is the beta closed?',
    ],
    answer:
      'GitQL is in Beta and we are onboarding beta users in small groups, so access is through the waitlist. Join the waitlist on the GitQL page.',
    source: gitql('waitlist', 'Join the GitQL beta'),
    product: 'gitql',
    action: { kind: 'install', product: 'gitql' },
  },
  {
    id: 'gitql-install',
    questions: ['How do I install GitQL?', 'Where do I download GitQL?'],
    answer:
      'GitQL is a single static binary for Windows, macOS and Linux, with no Oracle Instant Client or ODBC runtime to install. It is in Beta and onboarding goes through the waitlist. The install helper shows the quickstart once you have access.',
    source: gitql(feature('One binary, no client installs'), 'One binary, no client installs'),
    product: 'gitql',
    action: { kind: 'install', product: 'gitql' },
  },
  {
    id: 'gitql-changes-db',
    questions: ['Does GitQL change my database?', 'Is GitQL safe to run against a live database?'],
    answer:
      'Snapshot, diff, plan and drift only read catalog metadata. Only gitql apply runs a plan, after you review it, and it records what it applied.',
    source: gitql(faq('Does GitQL change my database?'), 'Does GitQL change my database?'),
    product: 'gitql',
  },
  {
    id: 'gitql-vs-flyway',
    questions: [
      'How is GitQL different from Flyway or Liquibase?',
      'GitQL vs Flyway',
      'GitQL vs Liquibase',
      'How does GitQL compare to other migration tools?',
    ],
    answer:
      'Flyway and Liquibase run an ordered list of migration scripts that you write. GitQL tracks the schema itself: it snapshots objects, diffs and merges them like code, and then generates the migration plan for you.',
    source: gitql(faq('How is GitQL different from Flyway or Liquibase?'), 'GitQL vs Flyway or Liquibase'),
    product: 'gitql',
  },
  {
    id: 'gitql-in-beta',
    questions: ['What is in the GitQL beta?', 'What is GitQL Hub mode?'],
    answer:
      'The Git-first CLI workflow on all four engines. Hub mode, which captures DDL changes made directly on the server, is still in development and will reach beta users first.',
    source: gitql(faq('What is in the beta?'), 'What is in the GitQL beta'),
    product: 'gitql',
  },
  {
    id: 'gitql-with-lineage',
    questions: ['Can I use GitQL with Lineage?', 'How do GitQL and Lineage fit together?'],
    answer: 'Yes. Lineage shows how objects depend on each other. GitQL tracks how those objects change over time.',
    source: gitql(faq('Can I use it alongside Lineage?'), 'Using GitQL alongside Lineage'),
    product: 'gitql',
  },
  {
    id: 'gitql-drift',
    questions: [
      'Can GitQL detect schema drift?',
      'Does GitQL work in CI?',
      'How can I tell if someone changed the live schema by hand?',
    ],
    answer:
      'Yes. gitql drift compares a live database with the committed schema and can fail the pipeline when they differ.',
    source: gitql(feature('Drift detection in CI'), 'Drift detection in CI'),
    product: 'gitql',
  },
  {
    id: 'gitql-pricing',
    questions: [
      'How much does GitQL cost?',
      'Is GitQL free?',
      'Will GitQL charge money after the beta ends?',
    ],
    answer:
      'GitQL is free during the beta. We will publish pricing before the beta ends, and beta users hear first. See the Pricing page.',
    source: { url: '/pricing', anchor: 'pricing-gitql', title: 'Pricing: GitQL' },
    product: 'gitql',
  },

  // ---- Company, pricing, open source ----
  {
    id: 'pricing-overview',
    questions: [
      'How much does Noesis cost?',
      'What are the Noesis prices?',
      'Is there a free plan?',
      'Do you charge in INR?',
    ],
    answer:
      'The Lineage CLI is free and open source, and the Lineage app has a free tier with paid Pro and Team plans. Embed has transparent monthly INR plans, paid via UPI, starting with a free development workspace. GitQL is free during the beta. See the Pricing page for the details.',
    source: { url: '/pricing', anchor: 'by-product', title: 'Pricing by product' },
    product: null,
  },
  {
    id: 'free-options',
    questions: [
      'Is anything at Noesis free to use?',
      'Can I use Noesis without paying?',
      'Is there a free tier?',
    ],
    answer:
      'The Lineage CLI, local viewer and MCP server are free and open source, and the Lineage app has a free tier. Embed has a free development workspace, and the free plan also covers the hosted Lineage viewer. GitQL is free during the beta. Lab projects are not sold. See the Pricing page.',
    source: { url: '/pricing', anchor: 'by-product', title: 'Pricing by product' },
    product: null,
  },
  {
    id: 'pricing-lab-not-for-sale',
    questions: ['Can I buy a Noesis Lab project?', 'Do Lab projects cost anything?'],
    answer: 'No. Lab projects are not for sale: we do not charge for research and development work.',
    source: { url: '/pricing', anchor: 'lab', title: 'Pricing: Lab projects' },
    product: null,
  },
  {
    id: 'open-source-overview',
    questions: [
      'What is open source at Noesis?',
      'Which Noesis tools are open source?',
      'Where is the Noesis code?',
      'Which parts of Noesis are Apache-2.0 and which are not?',
      'Can I read the source of the Embed SDK?',
      'Where is your GitHub?',
    ],
    answer:
      'The Lineage CLI and local viewer, the Lineage MCP server and VS Code extension, the noesis-embed SDK and the Embed MCP server are open source under Apache-2.0, so you can inspect, audit and run them. They are all in one public GitHub repository, github.com/usenoesis/Noesis, and the Open source page lists the folder for each. Hosted plans, such as Embed workspaces, are priced on the Pricing page.',
    source: { url: '/open-source', anchor: 'code', title: 'Where the code lives' },
    product: null,
  },
  {
    id: 'which-product',
    questions: [
      'Which Noesis product should I use?',
      'What products does Noesis make?',
      'What are the core Noesis products?',
    ],
    answer:
      'Lineage maps legacy SQL Server and PostgreSQL logic, GitQL puts schemas under Git-style version control, and Embed shares tenant-isolated dashboards with your customers. Everything else is in Noesis Lab.',
    source: ABOUT,
    product: null,
  },
  {
    id: 'about-noesis',
    questions: ['What is Noesis?', 'Who is behind Noesis?', 'What does Noesis mean?'],
    answer:
      'Noesis builds focused tools for the databases teams already run. The name is Greek for pure understanding: grasping something complex directly and clearly. Each product solves one specific problem well.',
    source: ABOUT,
    product: null,
  },

  // ---- Lab and Atlas ----
  {
    id: 'lab-what-is',
    questions: [
      'What is Noesis Lab?',
      'What is in the Lab?',
      'Which products are in research and development?',
      'What does Lab mean at Noesis?',
    ],
    answer:
      'Noesis Lab holds the projects we are still researching and building: Atlas, Terra, Nook, Patchwire and Tandem. They are not for production use, even where a preview is deployed. Our core products are Lineage, GitQL and Embed.',
    source: { url: '/lab', anchor: 'lab-projects', title: 'Noesis Lab' },
    product: null,
  },
  {
    id: 'lab-production',
    questions: [
      'Can I use Lab projects in production?',
      'Are Lab previews stable?',
      'Is it safe to depend on a Lab project for real work?',
    ],
    answer:
      'No. Deployed does not mean ready: some Lab projects run a public preview so we can learn from real use, but previews can change, lose data or be switched off.',
    source: { url: '/lab', anchor: 'how-the-lab-works', title: 'How the Lab works' },
    product: null,
  },
  {
    id: 'lab-graduation',
    questions: ['How does a project leave the Lab?', 'When will Lab projects launch?'],
    answer:
      'A project leaves the Lab when it is hardened, reviewed for security and in use with design partners. Each project shows the stage its own codebase is at, not a launch date.',
    source: { url: '/lab', anchor: 'how-the-lab-works', title: 'How the Lab works' },
    product: null,
  },
  {
    id: 'atlas-what-is',
    questions: ['What is Atlas?', 'What does Atlas by Noesis do?', 'Does Noesis have real-estate maps?'],
    answer:
      'Atlas by Noesis is a Noesis Lab research preview: property market maps with land use, transit, amenities and price trends, covering the Mumbai Metropolitan Region and Bengaluru. It is invite-only and not for production decisions.',
    source: { url: '/products/atlas', anchor: null, title: 'Atlas by Noesis' },
    product: 'atlas',
  },
  {
    id: 'atlas-access',
    questions: [
      'How do I get access to Atlas?',
      'Is Atlas available to buy?',
      'Can I try Atlas?',
      'Can I look at the real-estate price maps?',
    ],
    answer:
      'Atlas is invite-only: access to the preview is by invitation, and it is not sold. Follow R&D updates by joining the list on the Atlas page.',
    source: { url: '/products/atlas', anchor: 'waitlist', title: 'Atlas by Noesis' },
    product: 'atlas',
  },

  {
    id: 'nook-what-is',
    questions: [
      'What is Nook?',
      'What is the hosting project for tiny apps?',
      'Can I host a small internal app with Noesis?',
      'Is Nook available to use yet?',
    ],
    answer:
      'Nook by Noesis is a Noesis Lab project at the Prototype stage: a cloud for software with one to ten users. A short manifest and one command provision isolated tables, email-code login, scheduled jobs and outbound email. It does not host outside apps yet and is not for production use.',
    source: { url: '/products/nook', anchor: 'problem', title: 'Nook by Noesis' },
    product: 'nook',
  },

  // ---- Contact ----
  {
    id: 'contact',
    questions: [
      'How do I contact Noesis?',
      'Where can I get support?',
      'I have a billing question',
      'I want to talk to someone',
    ],
    answer:
      'Reach us on the Contact page for questions about Lineage, GitQL, Embed, workspace plans, the GitQL beta or Noesis Lab. This assistant is automated.',
    source: { url: '/contact', anchor: null, title: 'Contact' },
    product: null,
    action: { kind: 'contact' },
  },
];
