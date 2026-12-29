import type { MetadataRoute } from 'next';
import { LINEAGE_ORIGIN, PUBLIC_PATHS } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((p) => ({ url: `${LINEAGE_ORIGIN}${p}` }));
}
