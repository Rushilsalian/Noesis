import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LevelGate } from '../../../components/game/level-gate';
import { EmbedGame } from '../../../components/embed/embed-game';
import { LEVELS } from '../../../lib/game/levels';
import { EMBED_DATASETS, getEmbedDataset } from '../../../lib/embed/datasets';

export const dynamicParams = false;

export function generateStaticParams() {
  return EMBED_DATASETS.map((d) => ({ dataset: d.slug }));
}

export async function generateMetadata({ params }: PageProps<'/embed/[dataset]'>): Promise<Metadata> {
  const dataset = getEmbedDataset((await params).dataset);
  return dataset ? { title: `${dataset.name} · Embed Architect`, description: dataset.summary } : {};
}

export default async function EmbedDatasetPage({ params }: PageProps<'/embed/[dataset]'>) {
  const dataset = getEmbedDataset((await params).dataset);
  if (!dataset) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <LevelGate mode="embed" slug={dataset.slug} levels={LEVELS.embed}>
        <EmbedGame dataset={dataset} />
      </LevelGate>
    </div>
  );
}
