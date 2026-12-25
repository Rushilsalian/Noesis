import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/site';

/** Only the production deployment is indexable; previews and development block everything. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return { rules: [{ userAgent: '*', allow: '/' }], sitemap: `${SITE_URL}/sitemap.xml` };
}
