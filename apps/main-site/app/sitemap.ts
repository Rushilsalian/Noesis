import type { MetadataRoute } from 'next';
import { absoluteUrl, MARKETING_PATHS } from '../lib/site-config';

export default function sitemap(): MetadataRoute.Sitemap {
  return MARKETING_PATHS.map((p) => ({ url: absoluteUrl(p) }));
}
