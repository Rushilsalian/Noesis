import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getSessionUserId } from '../../../../lib/server/lineage/auth';
import { lookupReportBySlug } from '../../../../lib/server/lineage/reports';
import { SharedLineageLoader } from './shared-lineage-loader';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;

/** Deduped per request so metadata and page share one lookup (and one signed URL). */
const lookup = cache(async (slug: string) => lookupReportBySlug(slug, await getSessionUserId()));

/**
 * Not-found covers missing, pending, private-to-others and malformed slugs alike (never 403).
 * Shared reports are never indexed: noindex meta here, X-Robots-Tag via proxy.ts.
 */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookup(slug);
  if (!result.found) return { title: 'Not found', robots: { index: false, follow: false } };
  return {
    title: result.body.report.title,
    robots: { index: false, follow: false },
  };
}

export default async function SharedLineagePage({ params }: { params: Params }) {
  const { slug } = await params;
  const result = await lookup(slug);
  if (!result.found) notFound();
  return (
    <SharedLineageLoader
      title={result.body.report.title}
      downloadUrl={result.body.downloadUrl}
    />
  );
}
