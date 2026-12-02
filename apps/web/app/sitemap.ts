import type { MetadataRoute } from 'next';
import { absoluteUrl, MARKETING_PATHS, OTHER_PUBLIC_PATHS } from '../lib/marketing/site-config';

export default function sitemap(): MetadataRoute.Sitemap {
  return [...MARKETING_PATHS, ...OTHER_PUBLIC_PATHS].map((p) => ({ url: absoluteUrl(p) }));
}
