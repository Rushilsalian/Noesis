import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LineageEdge, LineageForeignKey, LineageGraph, LineageNode } from '@noesis/shared';
import { validateLineageData } from '../parse';
import { buildIndex } from '../model';
import { CARD_WIDTH, COLLAPSED_COLUMNS, HEADER_HEIGHT, MAX_KEY_ROWS, MAX_ROWS, ROW_HEIGHT, buildCard, endMark, lineFor } from './geometry';
import { inferLinks, normaliseType } from './infer';
import { ER_MAX_RELATIONSHIPS, buildErModel, selectEr } from './model';
import { erLayoutKey } from './use-er-layout';

/** `cols` like `id! customer_id:int name?`: `!` marks the primary key, `?` a nullable column. */
function table(name: string, cols: string, extra: Partial<LineageNode> = {}): LineageNode {
  const schema = extra.schema ?? 'dbo';
  const parsed = cols.split(' ').map((c) => {
    const [head = '', dataType = 'int'] = c.split(':');
    return { name: head.replace(/[!?]$/, ''), dataType, nullable: head.endsWith('?'), key: head.endsWith('!') };
  });
  const key = parsed.filter((c) => c.key).map((c) => c.name);
  return {
    id: `[${schema}].[${name.toLowerCase()}]`,
    type: 'table',
    schema,
    name,
    columns: parsed.map(({ name: n, dataType, nullable }) => ({ name: n, dataType, nullable })),
    ...(key.length > 0 ? { primaryKey: key } : {}),
    ...extra,
  };
}

function fk(from: string, to: string, columns: string[], foreignKeys?: LineageForeignKey[]): LineageEdge {
  const a = `[dbo].[${from}]`;
  const b = `[dbo].[${to}]`;
  return { id: `fk:${a}->${b}`, from: a, to: b, kind: 'fk', columns, source: 'catalog', ...(foreignKeys ? { foreignKeys } : {}) };
}

function model(nodes: LineageNode[], edges: LineageEdge[] = []) {
  return buildErModel(buildIndex({ schemaVersion: 1, meta: { scannedAt: '', databaseHash: '' }, nodes, edges, rules: [] } as unknown as LineageGraph));
}

const links = (...tables: LineageNode[]): string[] =>
  inferLinks(tables, new Set()).map((l) => `${l.child}.${l.column}->${l.parent}.${l.parentColumn}`);

describe('inferred links', () => {
  const customers = table('customers', 'id! name:varchar');

  it('matches singular, plural and camel-case names', () => {
    expect(links(customers, table('orders', 'id! customer_id'))).toEqual(['[dbo].[orders].customer_id->[dbo].[customers].id']);
    expect(links(table('Category', 'CategoryKey!'), table('Item', 'ItemKey! CategoryID'))).toHaveLength(1);
    expect(links(table('categories', 'id!'), table('item', 'id! category_id'))).toHaveLength(1);
  });

  it('matches a shared key name but never a bare id', () => {
    expect(links(table('Person', 'PersonCode!:char'), table('Note', 'NoteNo! PersonCode:char'))).toHaveLength(1);
    expect(links(customers, table('orders', 'id!'), table('logs', 'id other'))).toEqual([]);
  });

  it('needs matching types', () => {
    expect(links(customers, table('orders', 'id! customer_id:varchar(10)'))).toEqual([]);
    expect(links(customers, table('orders', 'id! customer_id:INTEGER'))).toHaveLength(1);
    expect(normaliseType('Decimal(10, 2)')).toBe('numeric');
  });

  it('prefers the same schema and gives up when several tables fit', () => {
    const crm = table('customers', 'id!', { schema: 'crm' });
    const web = table('customers', 'id!', { schema: 'web' });
    expect(links(crm, customers, table('orders', 'id! customer_id'))).toEqual(['[dbo].[orders].customer_id->[dbo].[customers].id']);
    expect(links(crm, web, table('orders', 'id! customer_id'))).toEqual([]);
  });

  it('never links a table by its own key, even to a namesake', () => {
    expect(links(table('orders', 'order_id!'), table('orders', 'order_id!', { schema: 'stage' }))).toEqual([]);
  });

  it('stays inside one database of a merged graph', () => {
    const other = table('customers', 'id!', { database: 'crm' });
    expect(links(other, table('orders', 'id! customer_id', { database: 'shop' }))).toEqual([]);
  });

  it('needs a single-column key, and falls back to names only when no table has keys', () => {
    expect(links(table('customers', 'id! region!'), table('orders', 'id! customer_id'))).toEqual([]);
    expect(links(table('customers', 'id name:varchar'), table('orders', 'id! customer_id'))).toEqual([]);
    expect(links(table('customers', 'customer_id name:varchar'), table('orders', 'order_id customer_id'))).toHaveLength(1);
  });

  it('skips declared columns', () => {
    const m = model([customers, table('orders', 'id! customer_id')], [fk('orders', 'customers', ['customer_id'])]);
    expect(m.declared).toHaveLength(1);
    expect(m.inferred).toEqual([]);
  });
});

describe('ER model', () => {
  it('keeps two keys between the same tables apart', () => {
    const m = model(
      [table('customer', 'id!'), table('orders', 'id! bill_to ship_to?')],
      [fk('orders', 'customer', ['bill_to', 'ship_to'], [
        { name: 'fk_b', columns: ['bill_to'], refColumns: ['id'] },
        { name: 'fk_s', columns: ['ship_to'], refColumns: ['id'] },
      ])],
    );
    expect(m.declared.map((r) => [r.name, r.parentOptional, r.childOne])).toEqual([['fk_b', false, false], ['fk_s', true, false]]);
    expect(new Set(m.declared.map((r) => r.id)).size).toBe(2);
  });

  it('is one-to-one only when the key is the whole primary key', () => {
    const one = (cols: string, key: string[]) =>
      model([table('p', 'id!'), table('c', cols)], [fk('c', 'p', key, [{ columns: key }])]).declared[0]?.childOne;
    expect(one('id! x', ['id'])).toBe(true);
    expect(one('a! b!', ['b', 'a'])).toBe(true);
    expect(one('a! b!', ['a'])).toBe(false);
    expect(one('a b', ['a'])).toBe(false);
  });

  it('reads files without key details as one relationship per edge', () => {
    const m = model([table('p', 'id'), table('c', 'id p1 p2')], [fk('c', 'p', ['p1', 'p2'])]);
    expect(m.hasKeyData).toBe(false);
    expect(m.declared).toMatchObject([{ columns: ['p1', 'p2'], refColumns: null, name: null }]);
  });

  it('ignores everything that is not a table', () => {
    const view = { ...table('v', 'id'), type: 'view', parseStatus: 'ok' } as LineageNode;
    expect(model([view, table('t', 'id!')]).tables.map((t) => t.name)).toEqual(['t']);
  });

  it('builds from the AdventureWorks golden file', () => {
    const path = join(import.meta.dirname, '../../../../tools/lineage-cli/tests/fixtures/expected/lineage.json');
    const parsed = validateLineageData(JSON.parse(readFileSync(path, 'utf8')));
    if (!parsed.ok) throw new Error(parsed.errors.join());
    const m = buildErModel(buildIndex(parsed.graph));
    expect(m.hasKeyData).toBe(true);
    expect(m.declared.length).toBeGreaterThan(0);
    for (const r of m.declared) expect(r.refColumns).toHaveLength(r.columns.length);
  });
});

describe('ER scope', () => {
  const chain = ['a', 'b', 'c', 'd'].map((n) => table(n, 'id!'));
  const m = model([...chain, table('x', 'id!', { schema: 'other' })], [fk('a', 'b', ['id']), fk('b', 'c', ['id']), fk('c', 'd', ['id'])]);
  const both = new Set(['dbo', 'other']);
  const names = (s: ReturnType<typeof selectEr>) => s.tables.map((t) => t.name);

  it('selects by schema, neighbourhood and schema filter', () => {
    expect(names(selectEr(m, m.declared, { kind: 'all' }, both))).toHaveLength(5);
    expect(names(selectEr(m, m.declared, { kind: 'schema', schema: 'other' }, both))).toEqual(['x']);
    expect(names(selectEr(m, m.declared, { kind: 'table', id: '[dbo].[a]', hops: 1 }, both))).toEqual(['a', 'b']);
    expect(names(selectEr(m, m.declared, { kind: 'table', id: '[dbo].[a]', hops: 2 }, both))).toEqual(['a', 'b', 'c']);
    expect(names(selectEr(m, m.declared, { kind: 'all' }, new Set(['other'])))).toEqual(['x']);
  });

  it('keeps the best connected tables, and always the focused one', () => {
    const s = selectEr(m, m.declared, { kind: 'all' }, both, 2);
    expect(names(s)).toEqual(['b', 'c']);
    expect(s.total).toBe(5);
    expect(s.relationships).toHaveLength(1);
    expect(names(selectEr(m, m.declared, { kind: 'table', id: '[dbo].[a]', hops: 3 }, both, 1))).toEqual(['a']);
  });
});

describe('ER cards and lines', () => {
  const wide = table('wide', `id! p_id ${Array.from({ length: 20 }, (_, i) => `c${i}`).join(' ')}`);
  const m = model([table('p', 'id!'), wide], [fk('wide', 'p', ['p_id'], [{ columns: ['p_id'], refColumns: ['id'] }])]);

  it('shows key columns first and the rest on demand', () => {
    const small = buildCard(wide, m.declared, false);
    expect(small.rows.map((r) => [r.name, r.primary, r.foreign])).toEqual([['id', true, null], ['p_id', false, 'declared']]);
    const full = buildCard(wide, m.declared, true);
    expect(full.rows).toHaveLength(22);
    expect(full.height).toBeGreaterThan(small.height);
    const noKeys = table('n', Array.from({ length: 12 }, (_, i) => `c${i}`).join(' '));
    expect(buildCard(noKeys, [], false).rows).toHaveLength(COLLAPSED_COLUMNS);
  });

  it('attaches lines to the facing sides and the right rows', () => {
    const cards = new Map(m.tables.map((t) => [t.id, buildCard(t, m.declared, false)]));
    const rel = m.declared[0];
    if (!rel) throw new Error('no relationship');
    const at = (childX: number, parentX: number) =>
      lineFor(rel, cards, { positions: { [rel.child]: { x: childX, y: 0 }, [rel.parent]: { x: parentX, y: 100 } }, width: 0, height: 0 });
    expect(at(0, 400)).toMatchObject({ child: { x: CARD_WIDTH, side: 'right' }, parent: { x: 400, side: 'left' } });
    expect(at(400, 0)).toMatchObject({ child: { x: 400, side: 'left' }, parent: { x: CARD_WIDTH, side: 'right' } });
    expect(at(0, 10)).toMatchObject({ child: { side: 'right' }, parent: { side: 'right' } });
    expect(at(0, 400)?.child.y).toBe(HEADER_HEIGHT + ROW_HEIGHT * 1.5 + 1);
    expect(at(0, 400)?.parent.y).toBe(100 + HEADER_HEIGHT + ROW_HEIGHT / 2 + 1);
  });

  it('gives a self-reference without rows a visible loop', () => {
    const self = model([table('t', 'id')], [fk('t', 't', [])]);
    const cards = new Map(self.tables.map((t) => [t.id, buildCard(t, [], false)]));
    const rel = self.declared[0];
    if (!rel) throw new Error('no relationship');
    const line = lineFor(rel, cards, { positions: { [rel.child]: { x: 0, y: 0 } }, width: 0, height: 0 });
    expect(line?.child.y).not.toBe(line?.parent.y);
  });

  it('draws marks outwards from the card', () => {
    expect(endMark({ x: 10, y: 5, side: 'right' }, 'many')).toContain('L22,5');
    expect(endMark({ x: 10, y: 5, side: 'left' }, 'many')).toContain('L-2,5');
  });

  it('keys layouts by card size and never like a lineage layout', () => {
    const req = (height: number) => ({ nodes: [{ id: 'a', width: 1, height }], edges: [] });
    expect(erLayoutKey('s', req(1))).toMatch(/^er\|/);
    expect(erLayoutKey('s', req(1))).not.toBe(erLayoutKey('s', req(2)));
  });

  it('stays fast and strict with the same tables in thousands of schemas', () => {
    const names = ['customer', 'orders', 'line', 'product', 'invoice'];
    const nodes = Array.from({ length: 4000 }, (_, s) =>
      names.map((n) => table(n, [`${n}_id!`, ...['customer_id', 'orders_id', 'product_id'].filter((c) => c !== `${n}_id`)].join(' '), { schema: `s${s}`, id: `[s${s}].[${n}]` })),
    ).flat();
    const start = performance.now();
    const links = inferLinks(nodes, new Set());
    expect(performance.now() - start).toBeLessThan(3000);
    expect(links.length).toBeGreaterThan(4000);
    expect(links.every((l) => l.child.split('.')[0] === l.parent.split('.')[0])).toBe(true);
  });

  it('finds the neighbours of a hub with tens of thousands of children quickly', () => {
    const count = 40_000;
    const nodes = [table('hub', 'id!'), ...Array.from({ length: count }, (_, i) => table(`t${i}`, 'hub_id'))];
    const m = model(nodes, Array.from({ length: count }, (_, i) => fk(`t${i}`, 'hub', ['hub_id'])));
    const start = performance.now();
    const s = selectEr(m, m.declared, { kind: 'table', id: '[dbo].[hub]', hops: 1 }, new Set(['dbo']));
    expect(performance.now() - start).toBeLessThan(2000);
    expect([s.tables.length, s.total]).toEqual([300, count + 1]);
  });

  it('limits the drawn relationships, keeping those of the focused table', () => {
    const [a, b, c] = [table('a', 'id! x'), table('b', 'id! x'), table('c', 'id! x')];
    const m = model([a, b, c], [fk('b', 'c', ['x']), fk('a', 'b', ['x'])]);
    const [bc, ab] = m.declared;
    if (!bc || !ab) throw new Error('no relationship');
    const many = [...Array.from({ length: ER_MAX_RELATIONSHIPS + 5 }, (_, i) => ({ ...bc, id: `bc${i}` })), ab];
    const s = selectEr(m, many, { kind: 'table', id: a.id, hops: 2 }, new Set(['dbo']));
    expect(s.relationships).toHaveLength(ER_MAX_RELATIONSHIPS);
    expect(s.relationships[0]).toBe(ab);
    expect(s.totalRelationships).toBe(ER_MAX_RELATIONSHIPS + 6);
  });

  it('cleans up hostile type names safely', () => {
    expect(normaliseType('constructor')).toBe('constructor');
    expect(normaliseType('__proto__')).toBe('__proto__');
    const start = performance.now();
    normaliseType('('.repeat(200_000));
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('reads a wide table once, however many keys it has', () => {
    const wide = table('wide', Array.from({ length: 20_000 }, (_, i) => `c${i}?`).join(' '));
    const keys = Array.from({ length: 256 }, (_, i) => ({ columns: [`c${i}`] }));
    const parents = Array.from({ length: 100 }, (_, i) => table(`p${i}`, 'pk!'));
    const edges = parents.map((p) => fk('wide', p.name, ['c0'], keys));
    const start = performance.now();
    const m = model([wide, ...parents], edges);
    expect(performance.now() - start).toBeLessThan(2000);
    expect(m.declared).toHaveLength(25_600);
    expect(m.declared.every((r) => r.parentOptional && !r.childOne)).toBe(true);
  });

  it('limits the rows of one card', () => {
    const wide = table('w', Array.from({ length: 5000 }, () => 'id!').join(' '), { primaryKey: ['id'] });
    expect(buildCard(wide, [], false).rows).toHaveLength(MAX_KEY_ROWS);
    const full = buildCard(wide, [], true);
    expect([full.rows.length, full.total]).toEqual([MAX_ROWS, 5000]);
  });
});
