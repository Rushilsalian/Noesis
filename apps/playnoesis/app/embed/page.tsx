import type { Metadata } from 'next';
import { DatasetList } from '../../components/game/dataset-list';
import { wavesFor } from '../../lib/embed/defender';
import { EMBED_DATASETS } from '../../lib/embed/datasets';
import { INSTALL_SLUG } from '../../lib/game/unlock';
import { EMBED_INSTALL_STEPS } from '../../lib/sandbox/embed-install';

export const metadata: Metadata = {
  title: 'Embed Architect',
  description: 'Ship multi-tenant dashboards with Embed by Noesis without leaking a customer’s data, then try to break them.',
};

export default function EmbedModePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="pn-label text-primary">Mode 2 · Embed by Noesis</p>
      <h1 className="mt-2 font-mono text-[clamp(2rem,5vw,3.5rem)] font-black uppercase tracking-tight">Embed Architect</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">
        Each dataset is a fictional B2B SaaS company whose customers want analytics inside the product. Rows stream to
        each customer’s dashboard while attacks ride the same pipe. Slot defence modules into the Noesis gateway and
        survive every wave. First set up Embed; each company then starts with a hands-on task.
      </p>
      <div className="mt-14 max-w-5xl">
        <DatasetList
          mode="embed"
          datasets={[
            {
              slug: INSTALL_SLUG,
              name: 'Set up Embed',
              industry: 'Setup sandbox',
              difficulty: 'Easy',
              summary: 'Put the first dashboard on a page. Choose a guided terminal, a click-through, or your own Embed workspace.',
              length: `${EMBED_INSTALL_STEPS.length} steps`,
              facts: ['read-only login', 'token route', 'allowed origins'],
            },
            ...EMBED_DATASETS.map((d) => ({
            slug: d.slug,
            name: d.name,
            industry: d.industry,
            difficulty: d.difficulty,
            summary: d.summary,
            length: `1 task · ${wavesFor(d.difficulty).length} waves`,
            facts: [`tenant: ${d.tenantColumn}`, `${d.tenants.length} tenants`, `${d.tables.length} tables`],
            })),
          ]}
        />
      </div>
    </div>
  );
}
