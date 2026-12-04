import { useMemo, useState, type ReactNode } from 'react';
import type { LineageNode } from '@noesis/shared';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { MAX_HOPS, type FocusDirection } from '../clustering';
import { describeRelations } from '../detail';
import type { GraphIndex } from '../model';
import { XIcon } from './icons';
import { STATUS_BADGE, TYPE_DOT } from './nodes';

const selectClass =
  'h-8 rounded-md border border-input bg-card px-2 text-sm text-foreground shadow-sm outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

interface DetailPanelProps {
  index: GraphIndex;
  node: LineageNode;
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

export function DetailPanel({ index, node, onSelect, onFocus, onClose }: DetailPanelProps) {
  const [hops, setHops] = useState(2);
  const [direction, setDirection] = useState<FocusDirection>('both');
  const sections = useMemo(() => describeRelations(index, node.id), [index, node.id]);
  const rules = index.rulesByNode.get(node.id) ?? [];
  const issues = node.parseIssues ?? [];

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

      {sections.map((section) => (
        <Section key={section.key} title={`${section.label} (${section.items.length})`}>
          <ul className="space-y-0.5">
            {section.items.map((item) => (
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
              </li>
            ))}
          </ul>
        </Section>
      ))}

      {rules.length > 0 ? (
        <Section title={`Rules (${rules.length})`}>
          <ul className="space-y-2">
            {rules.map((rule, i) => (
              <li key={`${rule.kind}-${rule.statementIndex}-${i}`}>
                <div className="text-xs text-muted-foreground">
                  {rule.kind} · statement {rule.statementIndex}
                </div>
                <pre className="mt-0.5 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-caption">
                  {rule.sql}
                </pre>
              </li>
            ))}
          </ul>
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
              {node.columns.map((c) => (
                <tr key={c.name}>
                  <td className="pr-2 font-mono">{c.name}</td>
                  <td className="pr-2 font-mono">{c.dataType}</td>
                  <td>{c.nullable ? 'yes' : 'no'}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
