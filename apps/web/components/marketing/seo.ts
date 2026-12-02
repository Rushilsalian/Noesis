import type { Metadata } from 'next';
import { absoluteUrl, type MarketingPath } from '../../lib/marketing/site-config';

export function pageMetadata(path: MarketingPath, title: string | null, description: string): Metadata {
  const url = absoluteUrl(path);
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: url },
    openGraph: { title: title ? `${title} | Noesis` : 'Noesis', description, url, type: 'website', siteName: 'Noesis' },
    twitter: { card: 'summary_large_image' },
  };
}
