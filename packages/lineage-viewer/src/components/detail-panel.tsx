import { useMemo, useState, type ReactNode } from 'react';
import type { LineageNode, LineageTriggerTiming } from '@noesis/shared';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { MAX_HOPS, type FocusDirection } from '../clustering';
import { describeRelations } from '../detail';
import { listImpactColumns, traceColumnImpact, type ColumnImpactDirection } from '../impact';
import type { ErRelationship } from '../er/model';
import type { GraphIndex } from '../model';
import { XIcon } from './icons';
import { STATUS_BADGE, TYPE_DOT } from './nodes';

const selectClass =
  'h-8 rounded-md border border-input bg-card px-2 text-sm text-foreground shadow-sm outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

interface DetailPanelProps {
  index: GraphIndex;
  node: LineageNode;
  /** ER view: this table's relationships, listed key by key instead of as foreign key edges. */
  relationships?: readonly ErRelationship[];
  selectedImpactColumn?: string | null;
  impactDirection?: ColumnImpactDirection;
  onInspectColumnImpact?: (column: string | null, direction?: ColumnImpactDirection) => void;
  onSelect(nodeId: string): void;
  onFocus(nodeId: string, hops: number, direction: FocusDirection): void;
  onClose(): void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 border-t pt-3">
      <h3 className="mb-2 font-mono text-caption uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** `(a, b) → (x, y)`, or just the child columns when the referenced ones are not known. */
function keyColumns(r: ErRelationship): string {
  const list = (names: readonly string[]): string => (names.length === 1 ? (names[0] as string) : `(${names.join(', ')})`);
  return r.refColumns ? `${list(r.columns)} → ${list(r.refColumns)}` : list(r.columns);
}

function KeyList({
  title,
  items,
  other,
  index,
  onSelect,
}: {
  title: string;
  items: readonly ErRelationship[];
  other: 'child' | 'parent';
  index: GraphIndex;
  onSelect(nodeId: string): void;
}) {
  if (items.length === 0) return null;
  return (
    <Section title={`${title} (${items.length})`}>
      <LongList items={items} className="space-y-1.5">
        {(r) => {
          const table = index.nodeById.get(r[other]);
          return (
            <li key={r.id} className="text-caption">
              <button
                type="button"
                onClick={() => onSelect(r[other])}
                className="inline-flex min-h-6 items-center text-left font-mono text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {table ? `${table.schema}.${table.name}` : r[other]}
              </button>
              <div className="break-words font-mono text-muted-foreground">{keyColumns(r)}</div>
              {r.name !== null ? <div className="break-words text-muted-foreground">{r.name}</div> : null}
              {r.inferred ? <div className="text-muted-foreground">Inferred, not declared in the database</div> : null}
            </li>
          );
        }}
      </LongList>
    </Section>
  );
}

const LIST_PAGE = 100;

/** Renders the first items of a list; a hub object can have thousands. */
function LongList<T>({ items, className, children }: { items: readonly T[]; className: string; children(item: T, i: number): ReactNode }) {
  const [limit, setLimit] = useState(LIST_PAGE);
  const rest = items.length - limit;
  return (
    <>
      <ul className={className}>{items.slice(0, limit).map(children)}</ul>
      {rest > 0 ? (
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setLimit((n) => n + LIST_PAGE * 5)}>
          Show more ({rest.toLocaleString('en-US')} left)
        </Button>
      ) : null}
    </>
  );
}

const TIMING_LABEL: Record<LineageTriggerTiming, string> = {
  before: 'Before',
  after: 'After',
  instead_of: 'Instead of',
};

export function DetailPanel({
  index,
  node,
  relationships,
  selectedImpactColumn = null,
  impactDirection = 'down',
  onInspectColumnImpact,
  onSelect,
  onFocus,
  onClose,
}: DetailPanelProps) {
  const [hops, setHops] = useState(2);
  const [direction, setDirection] = useState<FocusDirection>('both');
  const sections = useMemo(
    () => describeRelations(index, node.id).filter((s) => relationships === undefined || !s.key.startsWith('fk-')),
    [index, node.id, relationships],
  );
  const rules = index.rulesByNode.get(node.id) ?? [];
  const issues = node.parseIssues ?? [];
  const impactColumns = useMemo(() => listImpactColumns(index.graph, node.id), [index.graph, node.id]);
  const activeImpact = useMemo(() => {
    if (!selectedImpactColumn) return null;
    return traceColumnImpact(index.graph, {
      nodeId: node.id,
      column: selectedImpactColumn,
      direction: impactDirection,
    });
  }, [index.graph, node.id, selectedImpactColumn, impactDirection]);

  return (
    <aside
      aria-label={`Details for ${node.schema}.${node.name}`}
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[60%] w-full flex-col overflow-auto rounded-t-lg border-t bg-card p-4 text-small text-foreground shadow-lg lg:static lg:max-h-full lg:w-96 lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words font-mono text-h3 text-foreground">{node.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-2.5 rounded-full ${TYPE_DOT[node.type]}`} />
              {node.type}
            </span>
            <span className="font-mono">{node.schema}</span>
            {node.rowCount !== undefined ? <span>{node.rowCount.toLocaleString('en-US')} rows</span> : null}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close details" title="Close details">
          <XIcon />
        </Button>
      </div>

      {node.trigger !== undefined ? (
        <Section title="Trigger">
          <p>
            {TIMING_LABEL[node.trigger.timing]} {node.trigger.events.join(', ')}
          </p>
          <p className="mt-1 text-muted-foreground">{node.trigger.enabled ? 'Enabled' : 'Disabled: it does not run'}</p>
        </Section>
      ) : null}

      {node.parseStatus !== undefined ? (
        <Section title="Parse status">
          <Badge variant="ghost" className={STATUS_BADGE[node.parseStatus]}>
            {node.parseStatus}
          </Badge>
          {issues.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {issues.map((issue, i) => (
                <li key={`${issue.code}-${i}`}>
                  <code className="font-mono text-caption">{issue.code}</code>
                  {issue.line !== undefined ? ` (line ${issue.line})` : ''}: {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      <Section title="Focus">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
            Hops
            <select
              value={hops}
              onChange={(e) => setHops(Number(e.target.value))}
              className={selectClass}
            >
              {Array.from({ length: MAX_HOPS }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
            Direction
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as FocusDirection)}
              className={selectClass}
            >
              <option value="both">Up and downstream</option>
              <option value="up">Upstream</option>
              <option value="down">Downstream</option>
            </select>
          </label>
          <Button type="button" size="sm" onClick={() => onFocus(node.id, hops, direction)}>
            Focus on this object
          </Button>
        </div>
      </Section>

      {node.primaryKey !== undefined ? (
        <Section title="Primary key">
          <p className="break-words font-mono text-caption">{node.primaryKey.join(', ')}</p>
        </Section>
      ) : null}
      {relationships !== undefined ? (
        <>
          <KeyList
            key={`out:${node.id}`}
            title="Foreign keys"
            items={relationships.filter((r) => r.child === node.id)}
            other="parent"
            index={index}
            onSelect={onSelect}
          />
          <KeyList
            key={`in:${node.id}`}
            title="Referenced by"
            items={relationships.filter((r) => r.parent === node.id)}
            other="child"
            index={index}
            onSelect={onSelect}
          />
        </>
      ) : null}

      {sections.map((section) => (
        <Section key={section.key} title={`${section.label} (${section.items.length})`}>
          <LongList key={node.id} items={section.items} className="space-y-0.5">
            {(item) => (
              <li key={item.edgeId}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="inline-flex min-h-6 items-center text-left font-mono text-caption text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {item.label}
                </button>
                {item.columns.length > 0 ? (
                  <span className="ml-1 text-xs text-muted-foreground">
                    ({item.columns.join(', ')})
                  </span>
                ) : null}
                {item.note !== undefined ? <span className="ml-1 text-xs text-muted-foreground">{item.note}</span> : null}
              </li>
            )}
          </LongList>
        </Section>
      ))}

      {rules.length > 0 ? (
        <Section title={`Rules (${rules.length})`}>
          <LongList key={node.id} items={rules} className="space-y-2">
            {(rule, i) => (
              <li key={`${rule.kind}-${rule.statementIndex}-${i}`}>
                <div className="text-xs text-muted-foreground">
                  {rule.kind} · statement {rule.statementIndex}
                </div>
                <pre className="mt-0.5 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-caption">
                  {rule.sql}
                </pre>
              </li>
            )}
          </LongList>
        </Section>
      ) : null}

      {node.columns && node.columns.length > 0 ? (
        <Section title={`Columns (${node.columns.length})`}>
          <table className="w-full text-caption">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th scope="col" className="pr-2 font-medium">
                  Name
                </th>
                <th scope="col" className="pr-2 font-medium">
                  Type
                </th>
                <th scope="col" className="font-medium">
                  Null
                </th>
              </tr>
            </thead>
            <tbody>
              {node.columns.map((c) => {
                const isInspected =
                  selectedImpactColumn !== null &&
                  selectedImpactColumn.toLowerCase() === c.name.toLowerCase();
                return (
                  <tr key={c.name}>
                    <td className="pr-2 font-mono">
                      {onInspectColumnImpact ? (
                        <button
                          type="button"
                          onClick={() =>
                            onInspectColumnImpact(isInspected ? null : c.name, impactDirection)
                          }
                          title="What breaks if I change this column?"
                          className={`rounded px-1 text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                            isInspected ? 'bg-primary/15 font-medium text-primary' : 'text-primary'
                          }`}
                        >
                          {c.name}
                        </button>
                      ) : (
                        c.name
                      )}
                    </td>
                    <td className="pr-2 font-mono">{c.dataType}</td>
                    <td>{c.nullable ? 'yes' : 'no'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      ) : null}

      {impactColumns.length > 0 && onInspectColumnImpact ? (
        <Section title="Column impact">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
              Column
              <select
                aria-label="Column for impact analysis"
                value={selectedImpactColumn ?? ''}
                onChange={(e) =>
                  onInspectColumnImpact(e.target.value || null, impactDirection)
                }
                className={selectClass}
              >
                <option value="">Select column…</option>
                {impactColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-caption text-muted-foreground">
              Trace
              <select
                aria-label="Impact direction"
                value={impactDirection}
                onChange={(e) =>
                  onInspectColumnImpact(
                    selectedImpactColumn,
                    e.target.value as ColumnImpactDirection,
                  )
                }
                className={selectClass}
              >
                <option value="down">What breaks downstream</option>
                <option value="up">Upstream origins</option>
                <option value="both">Both</option>
              </select>
            </label>
            {selectedImpactColumn ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onInspectColumnImpact(null, impactDirection)}
              >
                Clear
              </Button>
            ) : null}
          </div>

          {activeImpact ? (
            activeImpact.hops.length > 0 ? (
              <div className="mt-2 space-y-2">
                <p className="text-caption text-muted-foreground">
                  Affects <strong>{activeImpact.summary.nodesCount}</strong> object(s) and{' '}
                  <strong>{activeImpact.summary.columnsCount}</strong> column(s) (
                  {activeImpact.summary.directCount} direct, {activeImpact.summary.transformCount}{' '}
                  transform, {activeImpact.summary.aggregateCount} aggregate).
                </p>
                <LongList
                  key={`${node.id}:${selectedImpactColumn}:${impactDirection}`}
                  items={activeImpact.hops}
                  className="space-y-1.5"
                >
                  {(hop, i) => {
                    const target = index.nodeById.get(hop.toNode);
                    const targetLabel = target ? `${target.schema}.${target.name}` : hop.toNode;
                    return (
                      <li
                        key={`${hop.direction}-${hop.depth}-${hop.toNode}-${hop.toColumn}-${i}`}
                        className="rounded-md bg-muted/60 px-2 py-1 text-caption"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-mono text-muted-foreground">
                            [{hop.depth}] {hop.kind}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelect(hop.toNode)}
                            className="font-mono text-primary underline-offset-2 hover:underline"
                          >
                            {targetLabel}.{hop.toColumn}
                          </button>
                        </div>
                        {hop.expression ? (
                          <div className="mt-0.5 truncate font-mono text-xs text-muted-foreground" title={hop.expression}>
                            {hop.expression}
                          </div>
                        ) : null}
                      </li>
                    );
                  }}
                </LongList>
              </div>
            ) : (
              <p className="mt-2 text-caption text-muted-foreground">
                No {impactDirection === 'both' ? '' : `${impactDirection}stream `}column lineage edges found for{' '}
                <code className="font-mono">{selectedImpactColumn}</code>.
              </p>
            )
          ) : (
            <p className="mt-2 text-caption text-muted-foreground">
              Click any column above or pick one here to see what breaks downstream if it changes.
            </p>
          )}
        </Section>
      ) : null}

      {node.sql !== undefined ? (
        <Section title="SQL">
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-caption">
            {node.sql}
          </pre>
        </Section>
      ) : null}

      <p className="mt-4 break-all font-mono text-caption text-muted-foreground" title="Node id">
        {node.id}
      </p>
    </aside>
  );
}
