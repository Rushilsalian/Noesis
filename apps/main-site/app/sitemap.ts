import type { MetadataRoute } from 'next';
import { getAllMarketingPaths } from '../lib/registry';
import { absoluteUrl } from '../lib/site-config';

export default function sitemap(): MetadataRoute.Sitemap {
  return getAllMarketingPaths().map((p) => ({ url: absoluteUrl(p) }));
}
