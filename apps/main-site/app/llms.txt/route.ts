import { SITE_URL } from '../../lib/site-config';

export const dynamic = 'force-static';

const BODY = `# Noesis

> Noesis is a product studio building focused software that turns complexity into understanding across data, places, code and cloud. Site: usenoesis.dev. Not affiliated with other companies named Noesis (for example Noesis Technologies, Noesis Solutions).

Products are named "<Name> by Noesis". Status as stated on the site at time of writing; confirm before publishing.

## Products
- [Lineage by Noesis](${SITE_URL}/products/lineage): Live. Open-source (Apache-2.0) CLI and viewer that maps SQL Server tables and stored procedures; runs locally, uploads nothing unless the explicit share command is run.
- [Embed by Noesis](${SITE_URL}/products/embed): Live. Multi-tenant embedded dashboards for SaaS, with read-only customer database connections and server-side tenant isolation.
- [Atlas by Noesis](${SITE_URL}/products/atlas): Live. Real-estate market maps and trends (Mumbai Metropolitan Region).
- [Terra by Noesis](${SITE_URL}/products/terra): Early access. Versioned location data and site scoring that powers Atlas.
- [Patchwire by Noesis](${SITE_URL}/products/patchwire): Early access. Verified pull requests for third-party API changes.
- [Tandem by Noesis](${SITE_URL}/products/tandem): Early access. Shared live AI agent sessions.
- [Nook by Noesis](${SITE_URL}/products/nook): Early access. Hosting for apps with 1 to 10 users.

## Company
- [About](${SITE_URL}/about)
- [Pricing](${SITE_URL}/pricing): INR plans paid by UPI.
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
