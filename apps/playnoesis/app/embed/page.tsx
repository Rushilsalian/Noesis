import type { Metadata } from 'next';
import { DatasetList } from '../../components/game/dataset-list';
import { wavesFor } from '../../lib/embed/defender';
import { EMBED_DATASETS } from '../../lib/embed/datasets';

export const metadata: Metadata = {
  title: 'Embed Architect',
  description: 'Ship multi-tenant dashboards with Embed by Noesis without leaking a customer’s data, then try to break them.',
};

export default function EmbedModePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="pn-label text-primary">Mode 2 · Embed by Noesis</p>
      <h1 className="pn-glow-text mt-2 font-mono text-[clamp(2rem,5vw,3.5rem)] font-black uppercase tracking-tight">Embed Architect</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">
        Each dataset is a fictional B2B SaaS company whose customers want analytics inside the product. Rows stream to
        each customer’s dashboard while attacks ride the same pipe. Slot defence modules into the Noesis gateway and
        survive every wave.
      </p>
      <div className="mt-14 max-w-5xl">
        <DatasetList
          mode="embed"
          datasets={EMBED_DATASETS.map((d) => ({
            slug: d.slug,
            name: d.name,
            industry: d.industry,
            difficulty: d.difficulty,
            summary: d.summary,
            pains: d.pains,
            challengeCount: wavesFor(d.difficulty).length,
            facts: [`tenant: ${d.tenantColumn}`, `${d.tenants.length} tenants`, `${d.tables.length} tables`],
          }))}
        />
      </div>
    </div>
  );
}
