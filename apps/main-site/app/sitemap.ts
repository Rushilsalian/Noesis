import type { MetadataRoute } from 'next';
import { getAllMarketingPaths, getBrandRegistry } from '../lib/registry';
import { absoluteUrl } from '../lib/site-config';

/** Guides carry their own date; other pages change with each deploy, so the build time is their date. */
export default function sitemap(): MetadataRoute.Sitemap {
  const buildTime = new Date();
  const guideDates = new Map(
    getBrandRegistry().guides.map((g) => [`/guides/${g.slug}`, new Date(g.updated ?? g.date)]),
  );
  return getAllMarketingPaths().map((p) => ({ url: absoluteUrl(p), lastModified: guideDates.get(p) ?? buildTime }));
}
