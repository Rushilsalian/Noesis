import type { Metadata } from 'next';
import {
  LINEAGE_PLAN_DEFINITIONS,
  PLAN_DEFINITIONS,
  STUDIO_DESCRIPTION,
  STUDIO_TAGLINE,
  type GuideFrontmatter,
  type ProductFrontmatter,
  type SellablePlan,
} from '@noesis/shared';
import { SOCIAL_PROFILES } from '../content/media';
import { absoluteUrl, GITHUB_URL, SITE_NAME, SITE_URL } from '../lib/site-config';

/** Per-page metadata: title, description, canonical, Open Graph and Twitter. */
export function pageMetadata(path: string, title: string | null, description: string, ogPath = '/opengraph-image'): Metadata {
  const url = absoluteUrl(path);
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${STUDIO_TAGLINE}`;
  const ogImage = absoluteUrl(ogPath);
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

export const HOME_TITLE = 'Noesis: SQL Lineage, Schema Versioning & Embedded Analytics';

/** Home leads with what the products do; the tagline alone matches no search. */
export function homeMetadata(): Metadata {
  const base = pageMetadata('/', null, STUDIO_DESCRIPTION);
  return {
    ...base,
    title: { absolute: HOME_TITLE },
    openGraph: { ...base.openGraph, title: HOME_TITLE },
    twitter: { ...base.twitter, title: HOME_TITLE },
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
        sameAs: [GITHUB_URL, ...Object.values(SOCIAL_PROFILES).map((p) => p.href)],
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

function planOffers(plans: readonly SellablePlan[], url: string): Record<string, unknown> {
  const prices = plans.map((p) => p.monthlyInr);
  return {
    '@type': 'AggregateOffer',
    priceCurrency: 'INR',
    lowPrice: Math.min(...prices),
    highPrice: Math.max(...prices),
    offerCount: plans.length,
    url,
  };
}

/** Only products people can buy or use today carry offers; Lab projects never do. */
function productOffers(slug: string): Record<string, unknown> | null {
  const url = absoluteUrl('/pricing');
  if (slug === 'lineage') return planOffers(Object.values(LINEAGE_PLAN_DEFINITIONS), url);
  if (slug === 'embed') {
    return planOffers([PLAN_DEFINITIONS.free, PLAN_DEFINITIONS.starter, PLAN_DEFINITIONS.growth], url);
  }
  if (slug === 'gitql') return { '@type': 'Offer', price: 0, priceCurrency: 'INR', url };
  return null;
}

/** Platforms the product runs on; web apps and Lab projects are "Web". */
const OPERATING_SYSTEMS: Readonly<Record<string, string>> = {
  lineage: 'Windows, macOS, Linux, Web',
  gitql: 'Windows, macOS, Linux',
};

export function faqJsonLd(faq: readonly { q: string; a: string }[], pageUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

export function softwareApplicationJsonLd(product: ProductFrontmatter, pageUrl: string): Record<string, unknown> {
  const alternateName = productAlternateNames(product.slug);
  const offers = productOffers(product.slug);
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${pageUrl}#software`,
    name: `${product.name} by Noesis`,
    ...(alternateName.length > 0 ? { alternateName } : {}),
    applicationCategory: offers ? 'DeveloperApplication' : 'BusinessApplication',
    operatingSystem: OPERATING_SYSTEMS[product.slug] ?? 'Web',
    ...(offers ? { offers } : {}),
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
  const image = absoluteUrl(`/guides/${guide.slug}/opengraph-image`);
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: 'article',
      images: [{ url: image, width: 1200, height: 630, alt: guide.title }],
      publishedTime: guide.date,
      modifiedTime: guide.updated ?? guide.date,
    },
    twitter: { ...base.twitter, images: [image] },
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
    image: absoluteUrl(`/guides/${guide.slug}/opengraph-image`),
    datePublished: guide.date,
    dateModified: guide.updated ?? guide.date,
    inLanguage: 'en',
    keywords: guide.keyword,
    author: organization,
    publisher: organization,
    about: { '@id': `${absoluteUrl(`/products/${guide.product}`)}#software` },
  };
}
