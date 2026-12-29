import type { LineageNode } from '@noesis/shared';
import type { GraphIndex } from '../model';
import { inferLinks } from './infer';

export interface ErRelationship {
  id: string;
  /** Child table: it holds the foreign key. */
  child: string;
  parent: string;
  name: string | null;
  columns: readonly string[];
  /** Pairs with `columns` by position; null when the scan did not record it. */
  refColumns: readonly string[] | null;
  /** Guessed from names and types, not declared in the database. */
  inferred: boolean;
  /** The key covers the child's whole primary key, so a parent row has at most one child row. */
  childOne: boolean;
  /** A child column is nullable, so a child row may have no parent. */
  parentOptional: boolean;
}

export interface ErModel {
  tables: readonly LineageNode[];
  tableById: ReadonlyMap<string, LineageNode>;
  declared: readonly ErRelationship[];
  inferred: readonly ErRelationship[];
  /** False for scans made before primary keys were recorded. */
  hasKeyData: boolean;
}

const lowerSet = (names: readonly string[]): Set<string> => new Set(names.map((n) => n.toLowerCase()));

type Cardinality = Pick<ErRelationship, 'childOne' | 'parentOptional'>;

/** Reads each table's columns once, however many keys it has. */
function cardinalityReader(): (child: LineageNode, columns: readonly string[]) => Cardinality {
  const facts = new Map<string, { key: Set<string>; nullable: Set<string> }>();
  return (child, columns) => {
    let table = facts.get(child.id);
    if (!table) {
      table = {
        key: lowerSet(child.primaryKey ?? []),
        nullable: lowerSet((child.columns ?? []).filter((c) => c.nullable).map((c) => c.name)),
      };
      facts.set(child.id, table);
    }
    const { key, nullable } = table;
    const used = [...lowerSet(columns)];
    return {
      childOne: key.size > 0 && key.size === used.length && used.every((c) => key.has(c)),
      parentOptional: used.some((c) => nullable.has(c)),
    };
  };
}

export function buildErModel(index: GraphIndex): ErModel {
  const tables = index.graph.nodes.filter((n) => n.type === 'table');
  const tableById = new Map(tables.map((t) => [t.id, t]));
  const declared: ErRelationship[] = [];
  const declaredColumns = new Set<string>();
  const cardinality = cardinalityReader();
  for (const edge of index.graph.edges) {
    if (edge.kind !== 'fk') continue;
    const child = tableById.get(edge.from);
    if (!child || !tableById.has(edge.to)) continue;
    for (const c of edge.columns ?? []) declaredColumns.add(`${child.id}\u0000${c.toLowerCase()}`);
    // Older scans merge every key between two tables into one edge without details.
    const keys = edge.foreignKeys ?? [{ columns: edge.columns ?? [] }];
    keys.forEach((fk, i) => {
      declared.push({
        id: `${edge.id}#${i}`,
        child: child.id,
        parent: edge.to,
        name: fk.name ?? null,
        columns: fk.columns,
        refColumns: fk.refColumns ?? null,
        inferred: false,
        ...cardinality(child, fk.columns),
      });
    });
  }
  const inferred = inferLinks(tables, declaredColumns).map((link): ErRelationship => {
    const child = tableById.get(link.child) as LineageNode;
    return {
      id: `inferred:${link.child}.${link.column}`,
      child: link.child,
      parent: link.parent,
      name: null,
      columns: [link.column],
      refColumns: [link.parentColumn],
      inferred: true,
      ...cardinality(child, [link.column]),
    };
  });
  return {
    tables,
    tableById,
    declared,
    inferred,
    hasKeyData:
      tables.some((t) => t.primaryKey !== undefined) || declared.some((r) => r.refColumns !== null),
  };
}

/** Each table's relationships, in one pass, so sizing the cards does not rescan them all per card. */
export function relationshipsByTable(relationships: readonly ErRelationship[]): ReadonlyMap<string, readonly ErRelationship[]> {
  const out = new Map<string, ErRelationship[]>();
  for (const r of relationships) {
    for (const id of r.child === r.parent ? [r.child] : [r.child, r.parent]) {
      const list = out.get(id);
      if (list) list.push(r);
      else out.set(id, [r]);
    }
  }
  return out;
}

/** More tables than this are never drawn at once; it is also where ELK gives way to the fast layout. */
export const ER_MAX_TABLES = 300;
/** Tables are limited, but the keys between them are not, so lines need their own limit. */
export const ER_MAX_RELATIONSHIPS = 2000;
export const ER_MAX_HOPS = 3;

export type ErScope =
  | { kind: 'all' }
  | { kind: 'schema'; schema: string }
  | { kind: 'table'; id: string; hops: number };

export interface ErSelection {
  tables: readonly LineageNode[];
  relationships: readonly ErRelationship[];
  /** Tables in scope before the limit. */
  total: number;
  /** Relationships between the drawn tables before the limit. */
  totalRelationships: number;
}

/** The tables and relationships to draw. Over the limit, the best connected tables win. */
export function selectEr(
  model: ErModel,
  relationships: readonly ErRelationship[],
  scope: ErScope,
  schemas: ReadonlySet<string>,
  limit: number = ER_MAX_TABLES,
): ErSelection {
  const allowed = new Set(model.tables.filter((t) => schemas.has(t.schema)).map((t) => t.id));
  const visible = relationships.filter((r) => allowed.has(r.child) && allowed.has(r.parent));
  /** Distance from the focused table; it stays inside the limit whatever its connections. */
  const distance = new Map<string, number>();
  let ids: string[];
  if (scope.kind === 'table') {
    const near = new Map<string, string[]>();
    const link = (from: string, to: string): void => {
      const list = near.get(from);
      if (list) list.push(to);
      else near.set(from, [to]);
    };
    for (const r of visible) {
      link(r.child, r.parent);
      link(r.parent, r.child);
    }
    let frontier = allowed.has(scope.id) ? [scope.id] : [];
    for (const id of frontier) distance.set(id, 0);
    for (let hop = 1; hop <= scope.hops && frontier.length > 0; hop++) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const other of near.get(id) ?? []) {
          if (distance.has(other)) continue;
          distance.set(other, hop);
          next.push(other);
        }
      }
      frontier = next;
    }
    ids = [...distance.keys()];
  } else {
    ids = [...allowed].filter((id) => scope.kind === 'all' || model.tableById.get(id)?.schema === scope.schema);
  }
  const total = ids.length;
  if (total > limit) {
    const inScope = new Set(ids);
    const degree = new Map<string, number>();
    for (const r of visible) {
      if (!inScope.has(r.child) || !inScope.has(r.parent)) continue;
      degree.set(r.child, (degree.get(r.child) ?? 0) + 1);
      degree.set(r.parent, (degree.get(r.parent) ?? 0) + 1);
    }
    ids = ids
      .sort(
        (a, b) =>
          (distance.get(a) ?? 0) - (distance.get(b) ?? 0) ||
          (degree.get(b) ?? 0) - (degree.get(a) ?? 0) ||
          (a < b ? -1 : 1),
      )
      .slice(0, limit);
  }
  const drawn = new Set(ids);
  let lines = visible.filter((r) => drawn.has(r.child) && drawn.has(r.parent));
  const totalRelationships = lines.length;
  if (totalRelationships > ER_MAX_RELATIONSHIPS) {
    if (scope.kind === 'table') {
      const own = (r: ErRelationship): boolean => r.child === scope.id || r.parent === scope.id;
      lines = [...lines.filter(own), ...lines.filter((r) => !own(r))];
    }
    lines = lines.slice(0, ER_MAX_RELATIONSHIPS);
  }
  return {
    tables: model.tables.filter((t) => drawn.has(t.id)),
    relationships: lines,
    total,
    totalRelationships,
  };
}
