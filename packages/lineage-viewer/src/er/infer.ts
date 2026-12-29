import type { LineageNode } from '@noesis/shared';

/** A guessed link: `column` of `child` probably holds the key of `parent`. */
export interface InferredLink {
  child: string;
  column: string;
  parent: string;
  parentColumn: string;
}

const TYPE_ALIASES = new Map(Object.entries({
  integer: 'int',
  int4: 'int',
  int8: 'bigint',
  int2: 'smallint',
  decimal: 'numeric',
  number: 'numeric',
  'character varying': 'varchar',
  varchar2: 'varchar',
  nvarchar2: 'nvarchar',
  character: 'char',
  bpchar: 'char',
  uniqueidentifier: 'uuid',
}));
/** Longer type names are cut: the file sets no limit, and the clean-up below is not linear. */
const MAX_TYPE_LENGTH = 256;

/** Type family: no length, precision or case, common aliases folded. Empty when unknown. */
export function normaliseType(type: string): string {
  const base = type.slice(0, MAX_TYPE_LENGTH).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  return TYPE_ALIASES.get(base) ?? base;
}

const plain = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The table name itself plus its likely singular forms. */
function nameForms(table: string): Set<string> {
  const name = plain(table);
  const forms = new Set([name]);
  if (name.endsWith('ies')) forms.add(`${name.slice(0, -3)}y`);
  if (name.endsWith('es')) forms.add(name.slice(0, -2));
  if (name.endsWith('s')) forms.add(name.slice(0, -1));
  forms.delete('');
  return forms;
}

interface Target {
  node: LineageNode;
  column: string;
  type: string;
}

/** Tables one name could mean, also split by schema, so a lookup never walks every namesake. */
interface Bucket {
  all: Set<Target>;
  bySchema: Map<string, Target[]>;
}

function push(map: Map<string, Bucket>, key: string, value: Target): void {
  let bucket = map.get(key);
  if (!bucket) map.set(key, (bucket = { all: new Set(), bySchema: new Map() }));
  bucket.all.add(value);
  const near = bucket.bySchema.get(value.node.schema);
  if (near) near.push(value);
  else bucket.bySchema.set(value.node.schema, [value]);
}

/** Only tables of the same database with a key of the same type can match. */
const bucketKey = (n: LineageNode, type: string, name: string): string =>
  [n.server ?? '', n.database ?? '', type, name].join('\u0000');

/** The single key column other tables would point at, or null. */
function targetOf(node: LineageNode, graphHasKeys: boolean): Target | null {
  const columns = node.columns ?? [];
  let name: string | undefined;
  if (graphHasKeys) {
    if (node.primaryKey?.length === 1) name = node.primaryKey[0];
  } else {
    // An older scan carries no keys: `id`, `<table>id` or `<table>_id` stands in.
    const forms = nameForms(node.name);
    name =
      columns.find((c) => c.name.toLowerCase() === 'id')?.name ??
      columns.find((c) => /id$/i.test(c.name) && forms.has(plain(c.name).slice(0, -2)))?.name;
  }
  const column = columns.find((c) => c.name.toLowerCase() === name?.toLowerCase());
  const type = column ? normaliseType(column.dataType) : '';
  return column && type !== '' ? { node, column: column.name, type } : null;
}

/**
 * Guesses relationships from names and types. Deliberately strict: a column gets a link only when
 * exactly one table fits, so a missing guess is more likely than a wrong one.
 * `declared` holds `<node id>\0<lower-case column>` for columns that already have a foreign key.
 */
export function inferLinks(tables: readonly LineageNode[], declared: ReadonlySet<string>): InferredLink[] {
  const graphHasKeys = tables.some((t) => t.primaryKey !== undefined);
  const byTableName = new Map<string, Bucket>();
  const byKeyName = new Map<string, Bucket>();
  const targets = new Map<string, Target>();
  for (const node of tables) {
    const target = targetOf(node, graphHasKeys);
    if (!target) continue;
    targets.set(node.id, target);
    for (const form of nameForms(node.name)) push(byTableName, bucketKey(node, target.type, form), target);
    const key = target.column.toLowerCase();
    if (key !== 'id') push(byKeyName, bucketKey(node, target.type, key), target);
  }

  const links: InferredLink[] = [];
  for (const child of tables) {
    const own = targets.get(child.id);
    for (const column of child.columns ?? []) {
      const lower = column.name.toLowerCase();
      if (lower === 'id' || declared.has(`${child.id}\u0000${lower}`)) continue;
      const type = normaliseType(column.dataType);
      const stem = lower.endsWith('id') ? plain(lower).slice(0, -2) : '';
      const found =
        (stem === '' ? undefined : byTableName.get(bucketKey(child, type, stem))) ??
        byKeyName.get(bucketKey(child, type, lower));
      if (!found) continue;
      // The table's own key is not a reference, not even to a namesake in another schema.
      if (own?.column.toLowerCase() === lower && found.all.has(own)) continue;
      const near = found.bySchema.get(child.schema);
      if ((near?.length ?? found.all.size) !== 1) continue;
      const [only] = near ?? found.all;
      if (only === undefined) continue;
      links.push({ child: child.id, column: column.name, parent: only.node.id, parentColumn: only.column });
    }
  }
  return links;
}
