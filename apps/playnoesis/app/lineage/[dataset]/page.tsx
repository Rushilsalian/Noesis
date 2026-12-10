import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { LineageGame } from '../../../components/lineage/lineage-game';
import { getLineageDataset, LINEAGE_DATASETS } from '../../../lib/lineage/datasets';

export const dynamicParams = false;

export function generateStaticParams() {
  return LINEAGE_DATASETS.map((d) => ({ dataset: d.slug }));
}

export async function generateMetadata({ params }: PageProps<'/lineage/[dataset]'>): Promise<Metadata> {
  const dataset = getLineageDataset((await params).dataset);
  return dataset ? { title: `${dataset.name} · Lineage Detective`, description: dataset.summary } : {};
}

export default async function LineageDatasetPage({ params }: PageProps<'/lineage/[dataset]'>) {
  const dataset = getLineageDataset((await params).dataset);
  if (!dataset) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/lineage" className="mb-6 inline-flex items-center gap-1 text-small text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Lineage datasets
      </Link>
      <LineageGame dataset={dataset} />
    </div>
  );
}
