import type { MetadataRoute } from 'next';
import { EMBED_DATASETS } from '../lib/embed/datasets';
import { LINEAGE_DATASETS } from '../lib/lineage/datasets';
import { SITE_URL } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    '/',
    '/lineage',
    '/embed',
    '/lineage/install',
    '/embed/install',
    ...LINEAGE_DATASETS.map((d) => `/lineage/${d.slug}`),
    ...EMBED_DATASETS.map((d) => `/embed/${d.slug}`),
  ];
  return paths.map((p) => ({ url: p === '/' ? SITE_URL : `${SITE_URL}${p}` }));
}
