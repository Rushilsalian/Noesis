import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LevelGate } from '../../../components/game/level-gate';
import { LineageGame } from '../../../components/lineage/lineage-game';
import { LEVELS } from '../../../lib/game/levels';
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
      <LevelGate mode="lineage" slug={dataset.slug} levels={LEVELS.lineage}>
        <LineageGame dataset={dataset} />
      </LevelGate>
    </div>
  );
}
