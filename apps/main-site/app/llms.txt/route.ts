import { SITE_URL } from '../../lib/site-config';

export const dynamic = 'force-static';

const BODY = `# Noesis

> Noesis builds focused tools for the databases teams already run: Lineage, GitQL and Embed. Other projects are research and development in Noesis Lab. Site: usenoesis.dev. Not affiliated with other companies named Noesis (for example Noesis Technologies, Noesis Solutions).

Products are named "<Name> by Noesis". Status as stated on the site at time of writing; confirm before publishing.

## Core products
- [Lineage by Noesis](${SITE_URL}/products/lineage): Live. Open-source (Apache-2.0) CLI and viewer that maps SQL Server and PostgreSQL tables, views and stored procedures, down to column level; runs locally, uploads nothing unless the explicit share command is run. Includes a local MCP server and a Claude skill.
- [Embed by Noesis](${SITE_URL}/products/embed): Live. Multi-tenant embedded dashboards for SaaS, with read-only connections (PostgreSQL, MySQL, SQL Server, BigQuery, Snowflake, ClickHouse) and server-side tenant isolation.
- [GitQL by Noesis](${SITE_URL}/products/gitql): Beta. Git-style version control for database schemas (branch, diff, merge, plan, apply, drift) across PostgreSQL, MySQL, SQL Server and Oracle.

## Noesis Lab (research and development, not for production use)
- [Noesis Lab](${SITE_URL}/lab): What the Lab is and how projects leave it.
- [Atlas by Noesis](${SITE_URL}/products/atlas): Research preview. Real-estate market maps and price-index trends (Mumbai Metropolitan Region and Bengaluru).
- [Terra by Noesis](${SITE_URL}/products/terra): Design stage. Versioned, licence-checked location data and site scoring.
- [Nook by Noesis](${SITE_URL}/products/nook): Prototype. Hosting for apps with 1 to 10 users.
- [Patchwire by Noesis](${SITE_URL}/products/patchwire): Design stage. Verified pull requests for third-party API changes.
- [Tandem by Noesis](${SITE_URL}/products/tandem): Design stage. Shared live AI agent sessions.

## Company
- [About](${SITE_URL}/about)
- [Pricing](${SITE_URL}/pricing): Lineage free; Embed INR plans paid by UPI; GitQL free during beta.
- [Open source](${SITE_URL}/open-source)
- [Changelog](${SITE_URL}/changelog)
- [Case studies](${SITE_URL}/case-study)
- [Contact](${SITE_URL}/contact)
- [Atlas data sources and terms](${SITE_URL}/legal/atlas-data)
- [Privacy](${SITE_URL}/legal/privacy)
`;

export function GET(): Response {
  return new Response(BODY, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
