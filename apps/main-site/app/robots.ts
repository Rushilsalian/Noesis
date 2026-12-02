import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/site-config';

/** Only the production deployment is indexable; previews and development block everything. */
function buildRobots(vercelEnv: string | undefined): MetadataRoute.Robots {
  if (vercelEnv !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

export default function robots(): MetadataRoute.Robots {
  return buildRobots(process.env.VERCEL_ENV);
}
