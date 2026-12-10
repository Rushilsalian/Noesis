import { useId, useMemo, useState } from 'react';
import type { LineageUnusedCategory, LineageUnusedItem, LineageUnusedReport } from '@noesis/shared';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { Checkbox } from '@noesis/ui/components/checkbox';
import { UNUSED_CATEGORIES, unusedToCsv } from '../analysis';
import { downloadText } from '../download';
import type { GraphIndex } from '../model';
import { XIcon } from './icons';

/** Short labels; the full sentence sits in each item's reason. */
export const UNUSED_CATEGORY_LABEL: Record<LineageUnusedCategory, string> = {
  table_unread: 'Tables never read or written',
  table_write_only: 'Tables written, never read',
  view_unread: 'Views never read',
  procedure_uncalled: 'Procedures never called',
  function_uncalled: 'Functions never called',
  broken_reference: 'Broken references',
};

export type UnusedState = { status: 'ready'; report: LineageUnusedReport } | { status: 'error'; message: string };

interface UnusedPanelProps {
  index: GraphIndex;
  state: UnusedState;
  exportName: string;
  /** Focus the node in the graph. */
  onSelect(nodeId: string): void;
  onClose(): void;
}

function itemKey(item: LineageUnusedItem): string {
  return `${item.category}|${item.id}|${item.missing ?? ''}`;
}

/**
 * Objects no other database object uses, plus broken references. The note is always visible: callers outside
 * the database (apps, jobs, reports) cannot be seen in a lineage graph.
 */
export function UnusedPanel({ index, state, exportName, onSelect, onClose }: UnusedPanelProps) {
  const noteId = useId();
  const [hidden, setHidden] = useState<ReadonlySet<LineageUnusedCategory>>(() => new Set());
  const report = state.status === 'ready' ? state.report : null;
  const visible = useMemo(
    () => (report ? report.items.filter((i) => !hidden.has(i.category)) : []),
    [report, hidden],
  );

  function toggle(category: LineageUnusedCategory): void {
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(category)) next.add(category);
      return next;
    });
  }

  return (
    <aside
      id="unused-panel"
      aria-label="Unused objects"
      aria-describedby={noteId}
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[60%] w-full flex-col overflow-auto rounded-t-lg border-t bg-card p-4 text-small text-foreground shadow-lg lg:static lg:max-h-full lg:w-96 lg:shrink-0 lg:rounded-none lg:border-r lg:border-t-0 lg:shadow-none"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-h3 text-foreground">Unused objects</h2>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close unused objects" title="Close unused objects">
          <XIcon />
        </Button>
      </div>
      <p id={noteId} className="mt-1 rounded-sm border border-warning/40 bg-warning/10 px-2 py-1.5 text-caption text-foreground">
        Not referenced by database code; apps may still use it.
      </p>

      {state.status === 'error' ? (
        <p role="alert" className="mt-3 rounded-sm border border-danger/40 bg-danger/10 px-2 py-1.5 text-danger">
          The analysis failed: {state.message}
        </p>
      ) : report !== null && report.items.length === 0 ? (
        <p role="status" className="mt-3 text-muted-foreground">
          Nothing found. Every table, view, procedure and function is referenced by another object in this graph.
        </p>
      ) : report !== null ? (
        <>
          <p className="mt-3 text-muted-foreground" aria-live="polite">
            {visible.length === report.items.length
              ? `${report.summary.total} found`
              : `${visible.length} of ${report.summary.total} shown`}
            {`: ${report.summary.high} high confidence, ${report.summary.low} low.`}
          </p>
          <fieldset className="mt-2">
            <legend className="mb-1 font-mono text-caption uppercase tracking-wide text-muted-foreground">Category</legend>
            {UNUSED_CATEGORIES.map((category) => (
              <CategoryCheck
                key={category}
                label={UNUSED_CATEGORY_LABEL[category]}
                count={report.summary.byCategory[category]}
                checked={!hidden.has(category)}
                onChange={() => toggle(category)}
              />
            ))}
          </fieldset>
          <div className="mt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={visible.length === 0}
              onClick={() => downloadText(`${exportName}-unused.csv`, unusedToCsv(visible), 'text/csv')}
            >
              Export CSV
            </Button>
          </div>
          {visible.length === 0 ? (
            <p role="status" className="mt-3 text-muted-foreground">
              No items in the selected categories.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-1" aria-label="Unused object list">
              {visible.map((item) => {
                const node = index.nodeById.get(item.id);
                return (
                  <li key={itemKey(item)}>
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      title={item.reason}
                      className="flex w-full flex-col gap-1 rounded-sm border border-transparent px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="min-w-0 break-words font-mono text-foreground">
                          {node ? `${node.schema}.${node.name}` : item.id}
                        </span>
                        <Badge
                          variant="ghost"
                          className={item.confidence === 'high' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}
                        >
                          {item.confidence} confidence
                        </Badge>
                      </span>
                      <span className="text-caption text-muted-foreground">
                        {UNUSED_CATEGORY_LABEL[item.category]}
                        {item.missing !== undefined ? ` (missing ${item.missing})` : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : null}
    </aside>
  );
}

function CategoryCheck({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange(): void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-7 items-center gap-2 rounded-sm px-1 hover:bg-accent">
      <Checkbox id={id} checked={checked} onCheckedChange={onChange} className="size-6 rounded-sm" />
      <label htmlFor={id} className="flex min-h-7 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-sm text-foreground">
        <span className="truncate">{label}</span>
        <span className="tabular-nums text-muted-foreground">{count}</span>
      </label>
    </div>
  );
}
