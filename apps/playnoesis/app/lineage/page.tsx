import type { Metadata } from 'next';
import { DatasetList } from '../../components/game/dataset-list';
import { LINEAGE_DATASETS } from '../../lib/lineage/datasets';

export const metadata: Metadata = {
  title: 'Lineage Detective',
  description: 'Solve SQL Server incidents with Lineage by Noesis: impact analysis, root cause, blind spots and clean-up.',
};

export default function LineageModePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="pn-label text-primary">Mode 1 · Lineage by Noesis</p>
      <h1 className="pn-glow-text mt-2 font-mono text-[clamp(2rem,5vw,3.5rem)] font-black uppercase tracking-tight">Lineage Detective</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">
        Each dataset is a fictional SQL Server database with real-world mess: nested procedures, linked servers,
        dynamic SQL and encrypted modules. Every level is three live rounds: contain a spill with the lights off, contain it again with
        the map and Impact scans, then walk upstream as a detective and fix the rule that broke the report.
      </p>
      <div className="mt-14 max-w-5xl">
        <DatasetList
          mode="lineage"
          datasets={LINEAGE_DATASETS.map((d) => ({
            slug: d.slug,
            name: d.name,
            industry: d.industry,
            difficulty: d.difficulty,
            summary: d.summary,
            pains: d.pains,
            challengeCount: 3,
            facts: [`${d.nodes.length} objects`, `${d.edges.length} edges`, ...d.schemas.map((s) => `${s}.*`)],
          }))}
        />
      </div>
    </div>
  );
}
