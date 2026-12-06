import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { goldenGraph } from './__fixtures__/lineage-golden';
import {
  ApiErrorCode,
  CreateReportRequest,
  CreateReportResponse,
  DeviceStartResponse,
  DeviceTokenResponse,
  GetReportResponse,
  LINEAGE_MAX_EDGES,
  LINEAGE_MAX_NODES,
  LineageGraph,
  NODE_ID_REGEX,
  ReportSummary,
  ReportVisibility,
} from './index';

const clone = (): typeof goldenGraph => structuredClone(goldenGraph);
const issuePaths = (g: unknown): string[] => {
  const r = LineageGraph.safeParse(g);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

describe('LineageGraph', () => {
  it('accepts the golden graph', () => {
    expect(LineageGraph.safeParse(goldenGraph).success).toBe(true);
  });

  it('rejects unknown schemaVersion', () => {
    expect(LineageGraph.safeParse({ ...clone(), schemaVersion: 2 }).success).toBe(false);
  });

  it('rejects unknown top-level keys', () => {
    expect(LineageGraph.safeParse({ ...clone(), extra: 1 }).success).toBe(false);
  });

  it('rejects duplicate node ids', () => {
    const g = clone();
    g.nodes.push({ ...g.nodes[1]! });
    expect(issuePaths(g)).toContain('nodes.4.id');
  });

  it('rejects duplicate edge ids', () => {
    const g = clone();
    g.edges.push({ ...g.edges[0]! });
    expect(issuePaths(g)).toContain('edges.2.id');
  });

  it('rejects edges to unknown nodes', () => {
    const g = clone();
    g.edges[0] = { ...g.edges[0]!, to: '[dbo].[missing]', id: 'reads:[dbo].[orders]->[dbo].[missing]' };
    expect(issuePaths(g)).toContain('edges.0.to');
  });

  it('rejects edge ids that do not match kind/from/to', () => {
    const g = clone();
    g.edges[0] = { ...g.edges[0]!, id: 'reads:wrong' };
    expect(issuePaths(g)).toContain('edges.0.id');
  });

  it('rejects rules referencing unknown nodes or tables', () => {
    const g = clone();
    g.rules[0] = { ...g.rules[0]!, nodeId: '[dbo].[nope]', tables: ['[dbo].[nope2]'] };
    const paths = issuePaths(g);
    expect(paths).toContain('rules.0.nodeId');
    expect(paths).toContain('rules.0.tables.0');
  });

  it('requires parseStatus on modules and forbids it on tables', () => {
    const g = clone();
    delete (g.nodes[2] as { parseStatus?: string }).parseStatus;
    expect(issuePaths(g)).toContain('nodes.2.parseStatus');
    const h = clone();
    h.nodes[0] = { ...h.nodes[0]!, parseStatus: 'ok' };
    expect(issuePaths(h)).toContain('nodes.0.parseStatus');
  });

  it('validates parseIssues codes and message length', () => {
    const g = clone();
    g.nodes[2] = {
      ...g.nodes[2]!,
      parseStatus: 'partial',
      parseIssues: [{ code: 'dynamic_sql', message: 'x', line: 3 }],
    };
    expect(LineageGraph.safeParse(g).success).toBe(true);
    g.nodes[2] = { ...g.nodes[2]!, parseIssues: [{ code: 'bogus' as 'dynamic_sql', message: 'x' }] };
    expect(LineageGraph.safeParse(g).success).toBe(false);
    g.nodes[2] = { ...g.nodes[2]!, parseIssues: [{ code: 'truncated', message: 'x'.repeat(501) }] };
    expect(LineageGraph.safeParse(g).success).toBe(false);
  });

  it('caps rule sql at 2000 chars', () => {
    const g = clone();
    g.rules[0] = { ...g.rules[0]!, sql: 'x'.repeat(2001) };
    expect(LineageGraph.safeParse(g).success).toBe(false);
  });

  it('validates optional columnEdges and checks referenced node ids', () => {
    const g = clone();
    g.columnEdges = [
      {
        fromNode: '[dbo].[orders]',
        fromColumn: 'total',
        toNode: '[dbo].[order_archive]',
        toColumn: 'total',
        kind: 'direct',
      },
      {
        fromNode: '[dbo].[orders]',
        fromColumn: 'total',
        toNode: '[dbo].[order_archive]',
        toColumn: 'total_cents',
        kind: 'transform',
        expression: 'CAST(total * 100 AS bigint)',
      },
    ];
    expect(LineageGraph.safeParse(g).success).toBe(true);
    g.columnEdges.push({
      fromNode: '[dbo].[missing]',
      fromColumn: 'id',
      toNode: '[dbo].[order_archive]',
      toColumn: 'id',
      kind: 'aggregate',
    });
    const paths = issuePaths(g);
    expect(paths).toContain('columnEdges.2.fromNode');
  });

  it('enforces node and edge caps', () => {
    const g = clone();
    const nodes = Array.from({ length: LINEAGE_MAX_NODES + 1 }, (_, i) => ({
      id: `[s].[t${i}]`,
      type: 'table' as const,
      schema: 's',
      name: `t${i}`,
    }));
    expect(LineageGraph.safeParse({ ...g, nodes }).success).toBe(false);
    const edge = g.edges[0]!;
    const edges = Array.from({ length: LINEAGE_MAX_EDGES + 1 }, () => edge);
    expect(LineageGraph.safeParse({ ...g, edges }).success).toBe(false);
  });

  it('rejects malformed meta hashes and dates', () => {
    const g = clone();
    expect(LineageGraph.safeParse({ ...g, meta: { ...g.meta, databaseHash: 'xyz' } }).success).toBe(false);
    expect(LineageGraph.safeParse({ ...g, meta: { ...g.meta, scannedAt: 'yesterday' } }).success).toBe(false);
  });
});

describe('node id regex', () => {
  it.each([
    '[dbo].[orders]',
    '[db].[dbo].[orders]',
    '[srv].[db].[dbo].[orders]',
    '[a]]b].[c]',
    '[a.b].[c d]',
    '[x]]]]].[y]',
  ])('accepts %s', (id) => {
    expect(NODE_ID_REGEX.test(id)).toBe(true);
  });

  it.each([
    'dbo.orders',
    '[orders]',
    '[a].[b].[c].[d].[e]',
    '[a]b].[c]',
    '[a].[]',
    '[a].[b]x',
    '[a]..[b]',
    '',
  ])('rejects %s', (id) => {
    expect(NODE_ID_REGEX.test(id)).toBe(false);
  });
});

describe('JSON Schema files', () => {
  const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');
  it('are identical and end with a newline', () => {
    const a = read('../schema/lineage-graph.v1.schema.json');
    const b = read('../../../tools/lineage-cli/src/noesis_lineage/schema/lineage-graph.v1.schema.json');
    expect(a).toBe(b);
    expect(a.endsWith('}\n')).toBe(true);
    expect(JSON.parse(a).additionalProperties).toBe(false);
  });
});

describe('share shapes', () => {
  const hash = 'c'.repeat(64);
  const req = {
    title: 'My report',
    visibility: 'unlisted',
    sizeBytes: 1000,
    sha256: hash,
    schemaVersion: 1,
    objectCount: 4,
  };
  const slug = 'A'.repeat(22);
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const when = '2026-12-01T10:00:00Z';

  it('ReportVisibility values', () => {
    expect(ReportVisibility.options).toEqual(['private', 'unlisted', 'public']);
  });

  it('CreateReportRequest accepts valid and enforces limits', () => {
    expect(CreateReportRequest.safeParse(req).success).toBe(true);
    expect(CreateReportRequest.safeParse({ ...req, title: '' }).success).toBe(false);
    expect(CreateReportRequest.safeParse({ ...req, title: 'x'.repeat(121) }).success).toBe(false);
    expect(CreateReportRequest.safeParse({ ...req, sizeBytes: 20_971_520 }).success).toBe(true);
    expect(CreateReportRequest.safeParse({ ...req, sizeBytes: 20_971_521 }).success).toBe(false);
    expect(CreateReportRequest.safeParse({ ...req, sha256: 'ABC' }).success).toBe(false);
    expect(CreateReportRequest.safeParse({ ...req, schemaVersion: 2 }).success).toBe(false);
    expect(CreateReportRequest.safeParse({ ...req, visibility: 'secret' }).success).toBe(false);
  });

  it('response shapes', () => {
    expect(
      CreateReportResponse.safeParse({
        id,
        slug,
        uploadUrl: 'https://x.example/u',
        uploadToken: 't',
        expiresAt: when,
      }).success,
    ).toBe(true);
    const summary = {
      id,
      title: 'T',
      visibility: 'public',
      slug,
      objectCount: 1,
      schemaVersion: 1,
      createdAt: when,
    };
    expect(ReportSummary.safeParse(summary).success).toBe(true);
    expect(ReportSummary.safeParse({ ...summary, slug: 'short' }).success).toBe(false);
    expect(
      GetReportResponse.safeParse({ report: summary, downloadUrl: 'https://x.example/d', expiresAt: when })
        .success,
    ).toBe(true);
    const dev = {
      deviceCode: 'd',
      userCode: 'ABCD2345',
      verificationUri: 'https://x.example/cli/device',
      expiresIn: 600,
      interval: 5,
    };
    expect(DeviceStartResponse.safeParse(dev).success).toBe(true);
    expect(DeviceStartResponse.safeParse({ ...dev, expiresIn: 60 }).success).toBe(false);
    expect(DeviceTokenResponse.safeParse({ token: 'nlc_abc123', expiresAt: when, accountEmail: 'r***@g***.com' }).success).toBe(true);
    expect(DeviceTokenResponse.safeParse({ token: 'abc', expiresAt: when, accountEmail: 'r***@g***.com' }).success).toBe(false);
  });

  it('ApiErrorCode includes the new lineage codes', () => {
    for (const c of [
      'authorization_pending',
      'expired_token',
      'payload_too_large',
      'invalid_graph',
      'report_limit',
      'rate_limited',
    ]) {
      expect(ApiErrorCode.safeParse(c).success).toBe(true);
    }
  });
});
