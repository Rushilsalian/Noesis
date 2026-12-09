import type { MetadataRoute } from 'next';
import { ATLAS_ORIGIN } from '../lib/site';

/** Only the production deployment is indexable; previews and development block everything. */
function buildRobots(vercelEnv: string | undefined): MetadataRoute.Robots {
  if (vercelEnv !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/map'] }],
    sitemap: `${ATLAS_ORIGIN}/sitemap.xml`,
  };
}

export default function robots(): MetadataRoute.Robots {
  return buildRobots(process.env.VERCEL_ENV);
}
