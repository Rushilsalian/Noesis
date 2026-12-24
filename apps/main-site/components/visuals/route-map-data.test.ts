import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTES, TALL_MAP, traceImpact, WIDE_MAP } from './route-map-data';

interface Graph {
  nodes: { id: string; type: string }[];
  edges: { kind: string; from: string; to: string }[];
}

const graph = JSON.parse(
  readFileSync(join(__dirname, '../../../../tools/lineage-cli/tests/fixtures/expected/lineage.json'), 'utf8'),
) as Graph;
const nodeId = (name: string) => name.toLowerCase().split('.').map((p) => `[${p}]`).join('.');
const edges = new Set(graph.edges.map((e) => `${e.kind}:${e.from}->${e.to}`));

describe('route map', () => {
  it('only draws relations that exist in the sample scan', () => {
    for (const r of ROUTES) {
      expect(graph.nodes.find((n) => n.id === nodeId(r.id))?.type).toBe(r.type);
      for (const t of r.reads) expect(edges).toContain(`reads:${nodeId(t)}->${nodeId(r.id)}`);
      const kind = r.type === 'view' ? 'reads' : 'writes';
      for (const t of r.feeds) expect(edges).toContain(`${kind}:${nodeId(r.id)}->${nodeId(t)}`);
    }
  });

  it.each([
    ['wide', WIDE_MAP],
    ['tall', TALL_MAP],
  ])('%s layout only uses known lines and stations', (_name, map) => {
    const tables = new Set(ROUTES.flatMap((r) => [...r.reads, ...r.feeds]));
    for (const id of Object.keys(map.paths)) expect(ROUTES.map((r) => r.id)).toContain(id);
    for (const s of map.stations) expect(tables).toContain(s.id);
  });

  it.each([WIDE_MAP, TALL_MAP])('draws every line and object it counts for each selectable table', (map) => {
    const drawn = new Set(map.stations.map((s) => s.id));
    for (const s of map.stations) {
      const impact = traceImpact(s.id);
      for (const r of impact.routes) expect(Object.keys(map.paths)).toContain(r);
      for (const t of impact.stations) expect(drawn).toContain(t);
    }
  });

  it('traces impact downstream', () => {
    const hub = traceImpact('Sales.SalesOrderHeader');
    expect(hub.routes.size).toBe(5);
    expect(hub.stations.size).toBe(6);
    expect(traceImpact('legacy.tbl_cust_agg').routes.size).toBe(0);
  });
});
