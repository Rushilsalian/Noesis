import type { MetadataRoute } from 'next';

/** Only the production deployment is indexable; previews and development block everything. */
function buildRobots(vercelEnv: string | undefined): MetadataRoute.Robots {
  if (vercelEnv !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  // /s/ is intentionally NOT disallowed: it is kept out of the index by X-Robots-Tag (proxy.ts), which crawlers can only see if they may fetch it.
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/cli/', '/w/'] }] };
}

export default function robots(): MetadataRoute.Robots {
  return buildRobots(process.env.VERCEL_ENV);
}
