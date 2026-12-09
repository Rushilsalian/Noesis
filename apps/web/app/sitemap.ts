import type { MetadataRoute } from 'next';
import { PUBLIC_PATHS, WEB_ORIGIN } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((p) => ({ url: `${WEB_ORIGIN}${p}` }));
}
