import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/marketing/site-config';

const DISALLOWED_IN_PRODUCTION = ['/app', '/api', '/auth', '/cli', '/sign-in', '/lineage/s/'];

/** Only the production deployment is indexable; previews and development block everything. */
function buildRobots(vercelEnv: string | undefined): MetadataRoute.Robots {
  if (vercelEnv !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: DISALLOWED_IN_PRODUCTION }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

export default function robots(): MetadataRoute.Robots {
  return buildRobots(process.env.VERCEL_ENV);
}
