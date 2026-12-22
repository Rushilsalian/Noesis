import type { Metadata } from 'next';
import { STUDIO_DESCRIPTION, STUDIO_TAGLINE, type GuideFrontmatter, type ProductFrontmatter } from '@noesis/shared';
import { absoluteUrl, GITHUB_URL, SITE_NAME, SITE_URL } from '../lib/site-config';

/** Per-page metadata: title, description, canonical, Open Graph and Twitter. */
export function pageMetadata(path: string, title: string | null, description: string): Metadata {
  const url = absoluteUrl(path);
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${STUDIO_TAGLINE}`;
  const ogImage = absoluteUrl('/opengraph-image');
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: url, types: { 'application/rss+xml': absoluteUrl('/guides/feed.xml') } },
    openGraph: {
      title: fullTitle,
      description,
      url,
      type: 'website',
      siteName: SITE_NAME,
      locale: 'en_IN',
      images: [{ url: ogImage, width: 1200, height: 630, alt: fullTitle }],
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images: [ogImage] },
  };
}

/** Stable entity ids shared by every host so search engines resolve one Noesis. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/** Spellings people search for the studio. Captured as entity names, never as visible keyword lists. */
export const BRAND_ALTERNATE_NAMES = ['usenoesis', 'Use Noesis', 'usenoesis.dev', 'Noesis Studio'] as const;

const DISAMBIGUATION =
  'Software product studio at usenoesis.dev building Lineage, GitQL and Embed, with Atlas, Terra, Nook, Patchwire and Tandem in Noesis Lab. Not Noesis Technologies or Noesis Solutions.';

/** Per-product alternate names (package names and "Noesis <Product>" word order). */
const PRODUCT_ALTERNATE_NAMES: Record<string, readonly string[]> = {
  lineage: ['Noesis Lineage', 'noesis-lineage', 'Lineage CLI'],
  embed: ['Noesis Embed', 'noesis-embed'],
  gitql: ['Noesis GitQL', 'GitQL CLI'],
  atlas: ['Noesis Atlas'],
  terra: ['Noesis Terra'],
  patchwire: ['Noesis Patchwire', 'Patchwire'],
  tandem: ['Noesis Tandem'],
  nook: ['Noesis Nook'],
};

/** Site-wide graph: Organization + WebSite, linked by @id. */
export function organizationJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: SITE_NAME,
        alternateName: [...BRAND_ALTERNATE_NAMES],
        url: SITE_URL,
        logo: absoluteUrl('/icon.svg'),
        description: STUDIO_DESCRIPTION,
        disambiguatingDescription: DISAMBIGUATION,
        sameAs: [GITHUB_URL],
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: SITE_NAME,
        alternateName: [...BRAND_ALTERNATE_NAMES],
        url: SITE_URL,
        inLanguage: 'en-IN',
        publisher: { '@id': ORGANIZATION_ID },
      },
    ],
  };
}

export function productAlternateNames(slug: string): string[] {
  return [...(PRODUCT_ALTERNATE_NAMES[slug] ?? [])];
}

export function softwareApplicationJsonLd(product: ProductFrontmatter, pageUrl: string): Record<string, unknown> {
  const alternateName = productAlternateNames(product.slug);
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${pageUrl}#software`,
    name: `${product.name} by Noesis`,
    ...(alternateName.length > 0 ? { alternateName } : {}),
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: product.oneLiner,
    url: product.appUrl ?? pageUrl,
    publisher: { '@id': ORGANIZATION_ID, '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function guideMetadata(guide: GuideFrontmatter): Metadata {
  const base = pageMetadata(`/guides/${guide.slug}`, guide.seoTitle ?? guide.title, guide.description);
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: 'article',
      publishedTime: guide.date,
      modifiedTime: guide.updated ?? guide.date,
    },
  };
}

export function articleJsonLd(guide: GuideFrontmatter, pageUrl: string): Record<string, unknown> {
  const organization = { '@id': ORGANIZATION_ID, '@type': 'Organization', name: SITE_NAME, url: SITE_URL };
  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    '@id': `${pageUrl}#article`,
    headline: guide.title,
    description: guide.description,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    image: absoluteUrl('/opengraph-image'),
    datePublished: guide.date,
    dateModified: guide.updated ?? guide.date,
    inLanguage: 'en',
    keywords: guide.keyword,
    author: organization,
    publisher: organization,
    about: { '@id': `${absoluteUrl(`/products/${guide.product}`)}#software` },
  };
}
