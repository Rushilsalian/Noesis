import type { Metadata } from 'next';
import { DatasetList } from '../../components/game/dataset-list';
import { INSTALL_SLUG } from '../../lib/game/unlock';
import { LINEAGE_DATASETS } from '../../lib/lineage/datasets';
import { LINEAGE_INSTALL_STEPS } from '../../lib/sandbox/lineage-install';

export const metadata: Metadata = {
  title: 'Lineage Detective',
  description: 'Solve SQL Server incidents with Lineage by Noesis: impact analysis, root cause, blind spots and clean-up.',
};

export default function LineageModePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="pn-label text-primary">Mode 1 · Lineage by Noesis</p>
      <h1 className="mt-2 font-mono text-[clamp(2rem,5vw,3.5rem)] font-black uppercase tracking-tight">Lineage Detective</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">
        Each dataset is a fictional SQL Server database with real-world mess: nested procedures, linked servers,
        dynamic SQL and encrypted modules. First install Lineage. After that, each company gives you hands-on tasks and three live
        rounds: contain a spill with the lights off, contain it again with the map, then find and fix the rule that broke the report.
      </p>
      <div className="mt-14 max-w-5xl">
        <DatasetList
          mode="lineage"
          datasets={[
            {
              slug: INSTALL_SLUG,
              name: 'Install Lineage',
              industry: 'Setup sandbox',
              difficulty: 'Easy',
              summary: 'Get the CLI running and draw your first map. Choose a guided terminal, a click-through, or the real CLI in your browser.',
              length: `${LINEAGE_INSTALL_STEPS.length} steps`,
              facts: ['uvx', 'ODBC Driver 18', 'read-only login'],
            },
            ...LINEAGE_DATASETS.map((d) => ({
            slug: d.slug,
            name: d.name,
            industry: d.industry,
            difficulty: d.difficulty,
            summary: d.summary,
            length: '2 tasks · 3 rounds',
            facts: [`${d.nodes.length} objects`, `${d.edges.length} edges`, ...d.schemas.map((s) => `${s}.*`)],
            })),
          ]}
        />
      </div>
    </div>
  );
}
