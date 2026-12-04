import type { Metadata } from 'next';
import { absoluteUrl, SITE_NAME, type MarketingPath } from '../lib/site-config';

/** Per-page metadata: title, description, canonical, Open Graph and Twitter. OG images come from the
 * file-based `opengraph-image.tsx` in each segment (Next merges them into openGraph/twitter). */
export function pageMetadata(path: MarketingPath, title: string | null, description: string): Metadata {
  const url = absoluteUrl(path);
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME}: see your data clearly`;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: url },
    openGraph: { title: fullTitle, description, url, type: 'website', siteName: SITE_NAME, locale: 'en_IN' },
    twitter: { card: 'summary_large_image', title: fullTitle, description },
  };
}
