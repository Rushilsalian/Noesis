import type { Metadata } from 'next';
import { STUDIO_DESCRIPTION, STUDIO_TAGLINE, type ProductFrontmatter } from '@noesis/shared';
import { absoluteUrl, SITE_NAME, SITE_URL } from '../lib/site-config';

/** Per-page metadata: title, description, canonical, Open Graph and Twitter. */
export function pageMetadata(path: string, title: string | null, description: string): Metadata {
  const url = absoluteUrl(path);
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${STUDIO_TAGLINE}`;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: url },
    openGraph: { title: fullTitle, description, url, type: 'website', siteName: SITE_NAME, locale: 'en_IN' },
    twitter: { card: 'summary_large_image', title: fullTitle, description },
  };
}

export function organizationJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    description: STUDIO_DESCRIPTION,
  };
}

export function softwareApplicationJsonLd(product: ProductFrontmatter, pageUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `${product.name} by Noesis`,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: product.oneLiner,
    url: product.appUrl ?? pageUrl,
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
    },
  };
}
