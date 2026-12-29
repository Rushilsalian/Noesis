import { createContext, memo, useContext, type CSSProperties } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { DiffNodeStatus } from '../analysis/union';
import { CARD_WIDTH, FOOTER_HEIGHT, HEADER_HEIGHT, MAX_ROWS, ROW_HEIGHT, type ErCard, type ErRow } from '../er/geometry';
import { useZoomStep } from '../lod';
import { DIFF_STYLE } from './nodes';

export interface ErTableData extends Record<string, unknown> {
  schema: string;
  name: string;
  card: ErCard;
  diff?: DiffNodeStatus;
}
export type ErTableNode = Node<ErTableData, 'erTable'>;

export interface ErCardActions {
  toggle(id: string): void;
  /** Exports always draw the columns, whatever the zoom. */
  fullDetail: boolean;
}
export const ErCardContext = createContext<ErCardActions>({ toggle: () => undefined, fullDetail: false });

/** Below this zoom the columns are unreadable, so a card shows only its name. */
const ROWS_ZOOM = 0.4;
const hidden: CSSProperties = { opacity: 0, pointerEvents: 'none' };

function KeyBadges({ row }: { row: ErRow }) {
  return (
    <span className="flex w-14 shrink-0 gap-1">
      {row.primary ? (
        <span title="Primary key" className="rounded-sm bg-primary/15 px-1 text-xs font-semibold text-primary">
          PK
        </span>
      ) : null}
      {row.foreign !== null ? (
        <span
          title={row.foreign === 'declared' ? 'Foreign key' : 'Inferred link, not declared in the database'}
          className={`rounded-sm border px-1 text-xs font-semibold text-foreground ${
            row.foreign === 'declared' ? 'border-input bg-muted' : 'border-dashed border-input'
          }`}
        >
          {row.foreign === 'declared' ? 'FK' : 'FK?'}
        </span>
      ) : null}
    </span>
  );
}

function footerText(card: ErCard): string {
  const cut = card.total > MAX_ROWS;
  if (card.expanded) return cut ? `First ${MAX_ROWS} of ${card.total}. Show fewer` : 'Show fewer columns';
  return cut ? `Show first ${MAX_ROWS} of ${card.total} columns` : `Show all ${card.total} columns`;
}

function ErTableView({ id, data, selected }: NodeProps<ErTableNode>) {
  const zoom = useZoomStep();
  const { toggle, fullDetail } = useContext(ErCardContext);
  const { card, name, schema, diff } = data;
  const rows = fullDetail || zoom >= ROWS_ZOOM;
  const frame = selected
    ? 'border-2 border-primary'
    : diff !== undefined && diff !== 'unchanged'
      ? DIFF_STYLE[diff].frame
      : 'border border-input';
  return (
    <div
      style={{ width: CARD_WIDTH, height: card.height }}
      className={`relative overflow-hidden rounded-sm bg-card text-left text-foreground shadow-sm ${frame}`}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} style={hidden} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={hidden} />
      {rows ? (
        <>
          <div style={{ height: HEADER_HEIGHT }} className="flex flex-col justify-center border-b bg-muted px-2.5">
            <span title={`${schema}.${name}`} className="truncate text-sm font-semibold leading-tight">
              {name}
            </span>
            <span className="truncate text-xs leading-tight text-muted-foreground">{schema}</span>
          </div>
          <ul aria-label={`Columns of ${schema}.${name}`}>
            {card.rows.map((row, i) => (
              <li key={i} style={{ height: ROW_HEIGHT }} className="flex items-center gap-1.5 px-2 text-xs">
                <KeyBadges row={row} />
                <span title={row.name} className="min-w-0 flex-1 truncate font-mono">
                  {row.name}
                </span>
                <span
                  title={`${row.dataType}, ${row.nullable ? 'nullable' : 'not null'}`}
                  className="max-w-24 truncate font-mono text-muted-foreground"
                >
                  {row.dataType}
                  {row.nullable ? '?' : ''}
                </span>
              </li>
            ))}
          </ul>
          {card.expandable ? (
            <button
              type="button"
              aria-expanded={card.expanded}
              style={{ height: FOOTER_HEIGHT }}
              onClick={(e) => {
                e.stopPropagation();
                toggle(id);
              }}
              onKeyDown={(e) => e.stopPropagation()}
              className="nodrag nopan w-full border-t px-2.5 text-left text-xs font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              {footerText(card)}
            </button>
          ) : null}
        </>
      ) : (
        <div title={`${schema}.${name}`} className="flex h-full items-center justify-center bg-muted px-2">
          <span style={{ fontSize: Math.min(40, 11 / Math.max(zoom, 0.02)) }} className="truncate font-semibold">
            {name}
          </span>
        </div>
      )}
    </div>
  );
}

export const ErTableNodeComponent = memo(ErTableView);
