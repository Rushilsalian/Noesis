import { useMemo, useState, type ReactNode } from 'react';
import type { LineageNode } from '@noesis/shared';
import { MAX_HOPS, type FocusDirection } from '../clustering';
import { describeRelations } from '../detail';
import type { GraphIndex } from '../model';
import { STATUS_BADGE } from './nodes';

interface DetailPanelProps {
  index: GraphIndex;
  node: LineageNode;
  onSelect(nodeId: string): void;
  onFocus(nodeId: string, hops: number, direction: FocusDirection): void;
  onClose(): void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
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
      className="flex max-h-full w-full flex-col overflow-auto border-t border-slate-300 bg-white p-4 text-sm text-slate-800 md:w-96 md:shrink-0 md:border-l md:border-t-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold text-slate-900 dark:text-slate-100">{node.name}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {node.schema} · {node.type}
            {node.rowCount !== undefined ? ` · ${node.rowCount.toLocaleString('en-US')} rows` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="rounded border border-slate-300 px-2 py-0.5 text-xs dark:border-slate-600"
        >
          Close
        </button>
      </div>

      {node.parseStatus !== undefined ? (
        <Section title="Parse status">
          <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[node.parseStatus]}`}>
            {node.parseStatus}
          </span>
          {issues.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {issues.map((issue, i) => (
                <li key={`${issue.code}-${i}`}>
                  <code className="text-xs">{issue.code}</code>
                  {issue.line !== undefined ? ` (line ${issue.line})` : ''}: {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      <Section title="Focus">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-xs">
            Hops
            <select
              value={hops}
              onChange={(e) => setHops(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900"
            >
              {Array.from({ length: MAX_HOPS }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-xs">
            Direction
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as FocusDirection)}
              className="rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="both">Up and downstream</option>
              <option value="up">Upstream</option>
              <option value="down">Downstream</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => onFocus(node.id, hops, direction)}
            className="rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            Focus on this object
          </button>
        </div>
      </Section>

      {sections.map((section) => (
        <Section key={section.key} title={`${section.label} (${section.items.length})`}>
          <ul className="space-y-1">
            {section.items.map((item) => (
              <li key={item.edgeId}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="text-left text-indigo-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300"
                >
                  {item.label}
                </button>
                {item.columns.length > 0 ? (
                  <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">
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
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {rule.kind} · statement {rule.statementIndex}
                </div>
                <pre className="mt-0.5 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">
                  {rule.sql}
                </pre>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {node.columns && node.columns.length > 0 ? (
        <Section title={`Columns (${node.columns.length})`}>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 dark:text-slate-400">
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
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">
            {node.sql}
          </pre>
        </Section>
      ) : null}

      <p className="mt-4 break-all text-[11px] text-slate-400" title="Node id">
        {node.id}
      </p>
    </aside>
  );
}
