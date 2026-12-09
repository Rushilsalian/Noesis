import type { MetadataRoute } from 'next';
import { getAllMarketingPaths } from '../lib/registry';
import { absoluteUrl } from '../lib/site-config';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return getAllMarketingPaths().map((p) => ({ url: absoluteUrl(p), lastModified }));
}
