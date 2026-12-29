import type { LineageDataset } from '../lineage/types';
import captured from './captured.json';
import type { Line } from './types';

type CapturedSlug = keyof typeof captured.sets;

/** Column counts are not part of the game graph, so they are given per fictional database. */
const COLUMNS: Readonly<Record<CapturedSlug, number>> = { 'kirana-mart': 29, 'citycare-billing': 214, 'finledger-core': 386 };

const plural = (dataset: LineageDataset, kind: string) => dataset.nodes.filter((n) => n.kind === kind).length;

export function isCaptured(slug: string): slug is CapturedSlug {
  return Object.hasOwn(captured.sets, slug);
}

/** What `noesis-lineage scan` prints for a dataset (wording from cli.py and scan.py). */
export function scanOutput(dataset: LineageDataset): Line[] {
  const modules = dataset.nodes.filter((n) => n.parseStatus);
  const parsed = (status: string) => modules.filter((n) => n.parseStatus === status).length;
  const rules = dataset.nodes.reduce((sum, n) => sum + (n.rules?.length ?? 0), 0);
  const objects = dataset.nodes.filter((n) => n.kind !== 'external').length;
  const columns = isCaptured(dataset.slug) ? COLUMNS[dataset.slug] : 0;
  return [
    { text: `Read ${objects} objects, ${columns} columns, ${modules.length} modules`, tone: 'dim' },
    {
      text:
        `Wrote lineage.json: ${dataset.nodes.length} nodes, ${dataset.edges.length} edges, ${rules} rules ` +
        `(${plural(dataset, 'table')} tables, ${plural(dataset, 'view')} views, ${plural(dataset, 'procedure')} procedures, ` +
        `${plural(dataset, 'function')} functions). Parse: ${parsed('ok')} ok, ${parsed('partial')} partial, ${parsed('failed')} failed.`,
      tone: 'ok',
    },
    { text: 'Nothing was uploaded.', tone: 'dim' },
  ];
}

/** Output of the real CLI's `impact`, captured by scripts/capture-cli.mjs. */
export function impactOutput(slug: string): Line[] {
  return isCaptured(slug) ? captured.sets[slug].impact.map((text) => ({ text })) : [];
}

export const RENDER_OUTPUT: readonly Line[] = [
  { text: 'Wrote lineage.html. Open it in a browser; nothing is loaded from the network.', tone: 'ok' },
];
