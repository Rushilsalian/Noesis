import type { LineageColumn, LineageNode } from '@noesis/shared';
import type { LayoutResult } from '../layout/types';
import type { ErRelationship } from './model';

export const CARD_WIDTH = 264;
export const HEADER_HEIGHT = 44;
export const ROW_HEIGHT = 24;
export const FOOTER_HEIGHT = 32;
/** Tables up to this size are always shown whole; longer ones start with their key columns. */
export const COLLAPSED_COLUMNS = 8;
/** Every row is drawn, so a card has a limit: key columns when collapsed, any columns when expanded. */
export const MAX_KEY_ROWS = 64;
export const MAX_ROWS = 1000;

export interface ErRow extends LineageColumn {
  primary: boolean;
  foreign: 'declared' | 'inferred' | null;
}

export interface ErCard {
  id: string;
  rows: readonly ErRow[];
  /** All columns of the table. */
  total: number;
  expanded: boolean;
  /** Has a "show all / show keys" button. */
  expandable: boolean;
  height: number;
}

/** Decides which rows a card shows, and so its size. */
export function buildCard(table: LineageNode, relationships: readonly ErRelationship[], expanded: boolean): ErCard {
  const primary = new Set((table.primaryKey ?? []).map((c) => c.toLowerCase()));
  const foreign = new Map<string, 'declared' | 'inferred'>();
  const referenced = new Set<string>();
  for (const r of relationships) {
    if (r.child === table.id) {
      for (const c of r.columns) {
        const key = c.toLowerCase();
        if (foreign.get(key) !== 'declared') foreign.set(key, r.inferred ? 'inferred' : 'declared');
      }
    }
    if (r.parent === table.id) for (const c of r.refColumns ?? []) referenced.add(c.toLowerCase());
  }
  const all = (table.columns ?? []).map((c): ErRow => {
    const key = c.name.toLowerCase();
    return { ...c, primary: primary.has(key), foreign: foreign.get(key) ?? null };
  });
  const expandable = all.length > COLLAPSED_COLUMNS;
  let rows: readonly ErRow[] = all.slice(0, MAX_ROWS);
  if (expandable && !expanded) {
    const keys = all.filter((c) => c.primary || c.foreign !== null || referenced.has(c.name.toLowerCase()));
    rows = keys.length > 0 ? keys.slice(0, MAX_KEY_ROWS) : all.slice(0, COLLAPSED_COLUMNS);
  }
  return {
    id: table.id,
    rows,
    total: all.length,
    expanded,
    expandable,
    height: HEADER_HEIGHT + rows.length * ROW_HEIGHT + (expandable ? FOOTER_HEIGHT : 0) + 2,
  };
}

export type Side = 'left' | 'right';

export interface ErEndpoint {
  x: number;
  y: number;
  side: Side;
}

export interface ErLine {
  child: ErEndpoint;
  parent: ErEndpoint;
}

/** Centre of the row that shows `column`, or of the header when it is hidden or not known. */
function rowY(card: ErCard, column: string | undefined): number {
  const at = column === undefined ? -1 : card.rows.findIndex((r) => r.name.toLowerCase() === column.toLowerCase());
  return at < 0 ? HEADER_HEIGHT / 2 : HEADER_HEIGHT + at * ROW_HEIGHT + ROW_HEIGHT / 2 + 1;
}

/** Where a relationship meets its two cards. A composite key attaches at its first column. */
export function lineFor(
  relationship: ErRelationship,
  cards: ReadonlyMap<string, ErCard>,
  layout: LayoutResult,
): ErLine | null {
  const child = cards.get(relationship.child);
  const parent = cards.get(relationship.parent);
  const c = layout.positions[relationship.child];
  const p = layout.positions[relationship.parent];
  if (!child || !parent || !c || !p) return null;
  let childSide: Side = 'right';
  let parentSide: Side = 'right';
  if (p.x >= c.x + CARD_WIDTH) parentSide = 'left';
  else if (c.x >= p.x + CARD_WIDTH) childSide = 'left';
  const childY = c.y + rowY(child, relationship.columns[0]);
  let parentY = p.y + rowY(parent, relationship.refColumns?.[0]);
  // A self-reference without known rows would otherwise be a line of zero height.
  if (childSide === parentSide && childY === parentY) parentY += 14;
  return {
    child: { x: c.x + (childSide === 'right' ? CARD_WIDTH : 0), y: childY, side: childSide },
    parent: { x: p.x + (parentSide === 'right' ? CARD_WIDTH : 0), y: parentY, side: parentSide },
  };
}

/** SVG path of the cardinality mark at one end, drawn outwards from the card. */
export function endMark(end: ErEndpoint, kind: 'many' | 'one' | 'zero-or-one'): string {
  const d = end.side === 'right' ? 1 : -1;
  const { x, y } = end;
  if (kind === 'many') return `M${x},${y - 6} L${x + 12 * d},${y} L${x},${y + 6}`;
  const bar = `M${x + 7 * d},${y - 6} V${y + 6}`;
  if (kind === 'one') return `${bar} M${x + 11 * d},${y - 6} V${y + 6}`;
  return `${bar} M${x + 10 * d},${y} a4,4 0 1,0 ${8 * d},0 a4,4 0 1,0 ${-8 * d},0`;
}
