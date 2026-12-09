import type { MetadataRoute } from 'next';
import { ATLAS_ORIGIN, PUBLIC_PATHS } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((p) => ({ url: p === '/' ? ATLAS_ORIGIN : `${ATLAS_ORIGIN}${p}` }));
}
