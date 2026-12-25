'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { LineageViewer, buildDiffUnion, type DiffNodeStatus } from '@noesis/lineage-viewer';
import type { LineageDiff, LineageDiffFinding, LineageGraph } from '@noesis/shared';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@noesis/ui/components/tabs';
import { EmptyState } from '@noesis/ui/layout/states';
import { Inbox } from 'lucide-react';

const PAGE = 200;

const FINDING_TITLE: Record<LineageDiffFinding['code'], string> = {
  removed_with_dependents: 'Removed, still referenced',
  new_parse_failure: 'New parse failure',
  new_unresolved_reference: 'New unresolved reference',
};

const FINDING_HELP: Record<LineageDiffFinding['code'], string> = {
  removed_with_dependents: 'These objects or columns are gone in B, but the objects listed still depend on them.',
  new_parse_failure: 'This module could not be parsed in B (it parsed in A, or it is new), so its lineage is incomplete.',
  new_unresolved_reference: 'A reference to an object the scan could not find appeared in B.',
};

const SIGN: Record<'added' | 'removed' | 'changed', { mark: string; tone: string }> = {
  added: { mark: '+', tone: 'text-success' },
  removed: { mark: '-', tone: 'text-danger' },
  changed: { mark: '~', tone: 'text-warning' },
};

/** A bounded list: long lists show the first rows and a "Show more" control. */
function Rows({ label, kind, rows }: { label: string; kind: 'added' | 'removed' | 'changed'; rows: ReactNode[] }) {
  const [shown, setShown] = useState(PAGE);
  if (rows.length === 0) return null;
  const { mark, tone } = SIGN[kind];
  return (
    <section aria-label={`${label} (${rows.length})`} className="mt-4 first:mt-0">
      <h3 className="mb-2 flex items-center gap-2 text-small font-medium text-foreground">
        <span aria-hidden="true" className={`font-mono ${tone}`}>
          {mark}
        </span>
        {label}
        <span className="tabular-nums text-muted-foreground">{rows.length.toLocaleString('en-US')}</span>
      </h3>
      <ul className="divide-y rounded-md border bg-card text-small">
        {rows.slice(0, shown).map((row, i) => (
          <li key={i} className="break-words px-3 py-1.5 font-mono">
            {row}
          </li>
        ))}
      </ul>
      {rows.length > shown ? (
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - shown)} more
        </Button>
      ) : null}
    </section>
  );
}

function NothingHere({ what }: { what: string }) {
  return (
    <EmptyState icon={Inbox} title={`No ${what} differences`} className="py-8">
      Both files agree on this part.
    </EmptyState>
  );
}

function fields(list: readonly string[]): ReactNode {
  return <span className="text-muted-foreground"> [{list.join(', ')}]</span>;
}

function FindingsTab({ findings }: { findings: readonly LineageDiffFinding[] }) {
  if (findings.length === 0) {
    return (
      <EmptyState icon={Inbox} title="No findings" className="py-8">
        Nothing was removed while still referenced, and no new parse failures or unresolved references appeared.
      </EmptyState>
    );
  }
  return (
    <ul className="flex flex-col gap-3" aria-label="Findings">
      {findings.map((f, i) => (
        <li key={i} className="rounded-md border bg-card p-3 text-small">
          <p className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{FINDING_TITLE[f.code]}</Badge>
            <span className="break-all font-mono text-foreground">
              {f.id}
              {f.column !== undefined ? `.${f.column}` : ''}
            </span>
          </p>
          <p className="mt-1 text-muted-foreground">{FINDING_HELP[f.code]}</p>
          {f.dependents.length > 0 ? (
            <div className="mt-2">
              <p className="text-caption font-medium text-foreground">
                {f.code === 'new_unresolved_reference' ? 'Used by' : 'Dependents'} ({f.dependents.length}
                {f.dependents.length === 50 ? ', first 50' : ''})
              </p>
              <ul className="mt-1 flex flex-col gap-0.5 font-mono text-caption text-foreground">
                {f.dependents.map((d) => (
                  <li key={d} className="break-all">
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const LEGEND: readonly { status: DiffNodeStatus; label: string; swatch: string }[] = [
  { status: 'added', label: 'Added in B', swatch: 'border-success bg-success/20' },
  { status: 'removed', label: 'Removed in B (dashed)', swatch: 'border-danger border-dashed bg-danger/20' },
  { status: 'changed', label: 'Changed', swatch: 'border-warning bg-warning/20' },
  { status: 'unchanged', label: 'Unchanged (faded)', swatch: 'border-input bg-card opacity-70' },
];

function GraphTab({ a, b, diff }: { a: LineageGraph; b: LineageGraph; diff: LineageDiff }) {
  const union = useMemo(() => buildDiffUnion(a, b, diff), [a, b, diff]);
  const counts = useMemo(() => {
    const out: Record<DiffNodeStatus, number> = { added: 0, removed: 0, changed: 0, unchanged: 0 };
    for (const s of union.status.values()) out[s] += 1;
    return out;
  }, [union]);
  return (
    <div>
      <ul aria-label="Graph legend" className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-small text-foreground">
        {LEGEND.map((item) => (
          <li key={item.status} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`inline-block h-3.5 w-6 rounded-sm border-2 ${item.swatch}`} />
            {item.label}
            <span className="tabular-nums text-muted-foreground">({counts[item.status].toLocaleString('en-US')})</span>
          </li>
        ))}
      </ul>
      <div className="h-[70vh] min-h-96 overflow-hidden rounded-lg border">
        <LineageViewer graph={union.graph} diffStatus={union.status} exportName="lineage-diff" />
      </div>
      <p className="mt-2 text-caption text-muted-foreground">
        Changed, added and removed nodes also carry their status as text. Rules are listed in the Rules tab, not drawn.
      </p>
    </div>
  );
}

export function DiffResults({ a, b, diff }: { a: LineageGraph; b: LineageGraph; diff: LineageDiff }) {
  const s = diff.summary;
  const nodeRows = (list: readonly string[]): ReactNode[] => list.map((id) => id);
  const tabs: { value: string; label: string; count: number }[] = [
    { value: 'findings', label: 'Findings', count: s.findings },
    { value: 'nodes', label: 'Nodes', count: s.nodesAdded + s.nodesRemoved + s.nodesChanged },
    { value: 'edges', label: 'Edges', count: s.edgesAdded + s.edgesRemoved + s.edgesChanged },
    { value: 'columns', label: 'Column edges', count: s.columnEdgesAdded + s.columnEdgesRemoved },
    { value: 'rules', label: 'Rules', count: s.rulesAdded + s.rulesRemoved },
    { value: 'graph', label: 'Graph', count: 0 },
  ];
  const colText = (k: LineageDiff['columnEdges']['added'][number]): string =>
    `${k.fromNode}.${k.fromColumn} -> ${k.toNode}.${k.toColumn}`;
  const ruleText = (k: LineageDiff['rules']['added'][number]): string => `${k.nodeId} ${k.kind} ${k.sqlHash}`;

  return (
    <Tabs defaultValue={s.findings > 0 ? 'findings' : 'nodes'} className="gap-4">
      <TabsList className="h-auto max-w-full flex-wrap justify-start" aria-label="Differences">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value}>
            {t.label}
            {t.value !== 'graph' ? (
              <span className="tabular-nums text-muted-foreground">{t.count.toLocaleString('en-US')}</span>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="findings">
        <FindingsTab findings={diff.findings} />
      </TabsContent>
      <TabsContent value="nodes">
        {s.nodesAdded + s.nodesRemoved + s.nodesChanged === 0 ? (
          <NothingHere what="node" />
        ) : (
          <>
            <Rows label="Added nodes" kind="added" rows={nodeRows(diff.nodes.added)} />
            <Rows label="Removed nodes" kind="removed" rows={nodeRows(diff.nodes.removed)} />
            <Rows
              label="Changed nodes"
              kind="changed"
              rows={diff.nodes.changed.map((c) => (
                <span key={c.id}>
                  {c.id}
                  {fields(c.fields)}
                </span>
              ))}
            />
          </>
        )}
      </TabsContent>
      <TabsContent value="edges">
        {s.edgesAdded + s.edgesRemoved + s.edgesChanged === 0 ? (
          <NothingHere what="edge" />
        ) : (
          <>
            <Rows label="Added edges" kind="added" rows={nodeRows(diff.edges.added)} />
            <Rows label="Removed edges" kind="removed" rows={nodeRows(diff.edges.removed)} />
            <Rows
              label="Changed edges"
              kind="changed"
              rows={diff.edges.changed.map((c) => (
                <span key={c.id}>
                  {c.id}
                  {fields(c.fields)}
                </span>
              ))}
            />
          </>
        )}
      </TabsContent>
      <TabsContent value="columns">
        {s.columnEdgesAdded + s.columnEdgesRemoved === 0 ? (
          <NothingHere what="column edge" />
        ) : (
          <>
            <Rows label="Added column edges" kind="added" rows={diff.columnEdges.added.map(colText)} />
            <Rows label="Removed column edges" kind="removed" rows={diff.columnEdges.removed.map(colText)} />
          </>
        )}
      </TabsContent>
      <TabsContent value="rules">
        {s.rulesAdded + s.rulesRemoved === 0 ? (
          <NothingHere what="rule" />
        ) : (
          <>
            <Rows label="Added rules" kind="added" rows={diff.rules.added.map(ruleText)} />
            <Rows label="Removed rules" kind="removed" rows={diff.rules.removed.map(ruleText)} />
          </>
        )}
      </TabsContent>
      <TabsContent value="graph">
        <GraphTab a={a} b={b} diff={diff} />
      </TabsContent>
    </Tabs>
  );
}
