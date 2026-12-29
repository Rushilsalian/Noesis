import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { goldenGraph } from './__fixtures__/lineage-golden';
import {
  ApiErrorCode,
  CatalogSnapshot,
  CreateScanRequest,
  GetScanResponse,
  ImportScanRequest,
  LINEAGE_ERRORS,
  LineageDiff,
  LineageGraph,
  LineageUnusedReport,
  ParseIssueCode,
  ParseJobRequest,
  ParseJobResponse,
  ScanStepResponse,
  ScanSummary,
  SCAN_CONSENT_VERSION,
} from './index';

const H = 'c'.repeat(64);
const NOW = '2026-12-01T10:00:00Z';
const UUID = '123e4567-e89b-42d3-a456-426614174000';
const clone = (): typeof goldenGraph => structuredClone(goldenGraph);

describe('graph v1 additive fields', () => {
  it('accepts script nodes and new optional fields', () => {
    const g = clone();
    g.nodes.push({
      id: '[~files].[etl/load.sql]',
      type: 'script',
      schema: '~files',
      name: 'etl/load.sql',
      origin: 'ddl',
      database: 'sales',
      server: 'prod',
      source: { file: 'etl/load.sql', line: 1 },
      parameters: [{ name: '@a', mode: 'inout', dataType: 'int' }],
    });
    g.meta.dialect = 'postgres';
    g.meta.inputKind = 'merge';
    g.meta.sources = [
      { alias: 'a', dialect: 'tsql', databaseHash: H, toolVersion: '0.2.0', scannedAt: NOW, objectCount: 3 },
    ];
    g.columnEdges = [
      {
        fromNode: g.nodes[0]!.id,
        fromColumn: 'a',
        toNode: g.nodes[1]!.id,
        toColumn: 'b',
        kind: 'direct',
        fromRole: 'parameter',
        toRole: 'column',
        via: [`${g.nodes[0]!.id}:@x`],
      },
    ];
    expect(LineageGraph.safeParse(g).success).toBe(true);
  });

  it('enforces limits', () => {
    const base = (): ReturnType<typeof clone> => {
      const g = clone();
      g.nodes.push({ id: '[~files].[a.sql]', type: 'script', schema: '~files', name: 'a.sql' });
      return g;
    };
    const withSource = (source: { file: string; line: number }): boolean => {
      const g = base();
      g.nodes[g.nodes.length - 1]!.source = source;
      return LineageGraph.safeParse(g).success;
    };
    expect(withSource({ file: 'a'.repeat(1024), line: 1 })).toBe(true);
    expect(withSource({ file: 'a'.repeat(1025), line: 1 })).toBe(false);
    expect(withSource({ file: 'a', line: 0 })).toBe(false);

    const withParams = (n: number): boolean => {
      const g = base();
      g.nodes[g.nodes.length - 1]!.parameters = Array.from({ length: n }, (_, i) => ({
        name: `@p${i}`,
        mode: 'in' as const,
      }));
      return LineageGraph.safeParse(g).success;
    };
    expect(withParams(2100)).toBe(true);
    expect(withParams(2101)).toBe(false);

    const withVia = (n: number): boolean => {
      const g = base();
      g.columnEdges = [
        {
          fromNode: g.nodes[0]!.id,
          fromColumn: 'a',
          toNode: g.nodes[1]!.id,
          toColumn: 'b',
          kind: 'direct',
          via: Array.from({ length: n }, (_, i) => `${g.nodes[0]!.id}:@v${i}`),
        },
      ];
      return LineageGraph.safeParse(g).success;
    };
    expect(withVia(16)).toBe(true);
    expect(withVia(17)).toBe(false);
  });

  it('rejects bad enum values and too many sources', () => {
    const g = clone();
    g.meta.sources = Array.from({ length: 65 }, () => ({
      alias: 'a',
      dialect: 'tsql' as const,
      databaseHash: H,
      toolVersion: '1',
      scannedAt: NOW,
      objectCount: 0,
    }));
    expect(LineageGraph.safeParse(g).success).toBe(false);
    const bad = { ...clone(), meta: { ...clone().meta, dialect: 'db2' } };
    expect(LineageGraph.safeParse(bad).success).toBe(false);
  });

  it('adds the new parse issue codes', () => {
    for (const c of [
      'jinja_unrendered',
      'redefined',
      'definition_unavailable',
      'unsupported_language',
      'variable_unresolved',
      'driver_missing',
    ]) {
      expect(ParseIssueCode.safeParse(c).success).toBe(true);
    }
  });

  it('script nodes must not carry parseStatus', () => {
    const g = clone();
    g.nodes.push({ id: '[~files].[a.sql]', type: 'script', schema: '~files', name: 'a.sql', parseStatus: 'ok' });
    expect(LineageGraph.safeParse(g).success).toBe(false);
  });
});

describe('existing lineage fixtures still parse', () => {
  it('parses the golden graph and the CLI expected graph', () => {
    expect(LineageGraph.safeParse(goldenGraph).success).toBe(true);
    const cli = resolve(__dirname, '../../../tools/lineage-cli/tests');
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.json') && /expected/.test(p)) files.push(p);
      }
    };
    walk(cli);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const raw: unknown = JSON.parse(readFileSync(f, 'utf-8'));
      if (typeof raw === 'object' && raw !== null && 'schemaVersion' in raw) {
        expect(LineageGraph.safeParse(raw).success, f).toBe(true);
      }
    }
  });

  it('parses the existing catalog snapshots as v1', () => {
    const dir = resolve(__dirname, '../../../tools/lineage-cli/tests/fixtures/catalog');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const raw: unknown = JSON.parse(readFileSync(join(dir, f), 'utf-8'));
      const r = CatalogSnapshot.safeParse(raw);
      expect(r.success, f).toBe(true);
    }
  });
});

describe('LineageDiff', () => {
  const side = { databaseHash: H, scannedAt: NOW, toolVersion: '0.2.0' };
  const valid = {
    diffVersion: 1,
    a: side,
    b: side,
    summary: {
      nodesAdded: 1, nodesRemoved: 0, nodesChanged: 1, edgesAdded: 0, edgesRemoved: 0, edgesChanged: 0,
      columnEdgesAdded: 0, columnEdgesRemoved: 0, rulesAdded: 0, rulesRemoved: 0, findings: 1,
    },
    nodes: { added: ['[dbo].[a]'], removed: [], changed: [{ id: '[dbo].[b]', fields: ['sql'] }] },
    edges: { added: [], removed: [], changed: [] },
    columnEdges: { added: [], removed: [] },
    rules: { added: [], removed: [] },
    findings: [{ code: 'removed_with_dependents', id: '[dbo].[c]', dependents: ['[dbo].[d]'] }],
  };
  it('accepts a valid diff', () => {
    expect(LineageDiff.safeParse(valid).success).toBe(true);
  });
  it('rejects bad version, field and finding code', () => {
    expect(LineageDiff.safeParse({ ...valid, diffVersion: 2 }).success).toBe(false);
    const f = structuredClone(valid);
    f.nodes.changed[0]!.fields = ['nope'];
    expect(LineageDiff.safeParse(f).success).toBe(false);
    const c = structuredClone(valid);
    c.findings[0]!.code = 'other';
    expect(LineageDiff.safeParse(c).success).toBe(false);
  });
  it('caps dependents at 50', () => {
    const mk = (n: number): unknown => ({
      ...valid,
      findings: [{ code: 'new_parse_failure', id: '[dbo].[c]', dependents: Array.from({ length: n }, () => '[dbo].[d]') }],
    });
    expect(LineageDiff.safeParse(mk(50)).success).toBe(true);
    expect(LineageDiff.safeParse(mk(51)).success).toBe(false);
  });
});

describe('LineageUnusedReport', () => {
  const byCategory = {
    table_unread: 1, table_write_only: 0, view_unread: 0, procedure_uncalled: 0, function_uncalled: 0,
    broken_reference: 1,
  };
  const valid = {
    reportVersion: 1,
    items: [
      { id: '[dbo].[t]', category: 'table_unread', confidence: 'high', reason: 'never read' },
      { id: '[dbo].[v]', category: 'broken_reference', missing: '[dbo].[gone]', confidence: 'low', reason: 'x' },
    ],
    summary: { total: 2, byCategory, high: 1, low: 1 },
  };
  it('accepts valid and rejects invalid', () => {
    expect(LineageUnusedReport.safeParse(valid).success).toBe(true);
    const bad = structuredClone(valid);
    bad.items[0]!.category = 'zzz';
    expect(LineageUnusedReport.safeParse(bad).success).toBe(false);
    const bad2 = structuredClone(valid);
    bad2.items[0]!.confidence = 'medium';
    expect(LineageUnusedReport.safeParse(bad2).success).toBe(false);
    expect(LineageUnusedReport.safeParse({ ...valid, reportVersion: 2 }).success).toBe(false);
  });
});

describe('CatalogSnapshot', () => {
  it('accepts v1 to v3, requires dialect on v2', () => {
    expect(CatalogSnapshot.safeParse({ formatVersion: 1, objects: [] }).success).toBe(true);
    expect(CatalogSnapshot.safeParse({ formatVersion: 2, dialect: 'tsql', objects: [] }).success).toBe(true);
    expect(CatalogSnapshot.safeParse({ formatVersion: 2, objects: [] }).success).toBe(false);
    expect(CatalogSnapshot.safeParse({ formatVersion: 3, objects: [], triggers: [] }).success).toBe(true);
    expect(CatalogSnapshot.safeParse({ formatVersion: 2, dialect: 'tsql', triggers: [] }).success).toBe(false);
    expect(CatalogSnapshot.safeParse({ formatVersion: 4, dialect: 'tsql' }).success).toBe(true);
    expect(CatalogSnapshot.safeParse({ formatVersion: 3, primaryKeys: [] }).success).toBe(false);
    expect(CatalogSnapshot.safeParse({ formatVersion: 5, dialect: 'tsql' }).success).toBe(false);
    expect(
      CatalogSnapshot.safeParse({ formatVersion: 2, dialect: 'mssql', objects: [] }).success,
    ).toBe(false);
  });
});

describe('scan contracts', () => {
  const create = {
    workspaceId: UUID,
    datasourceId: UUID,
    label: 'Nightly',
    consent: { hostedNotice: true, version: SCAN_CONSENT_VERSION },
  };
  it('validates CreateScanRequest', () => {
    expect(CreateScanRequest.safeParse(create).success).toBe(true);
    expect(CreateScanRequest.safeParse({ ...create, label: 'a'.repeat(120) }).success).toBe(true);
    expect(CreateScanRequest.safeParse({ ...create, label: 'a'.repeat(121) }).success).toBe(false);
    expect(CreateScanRequest.safeParse({ ...create, label: '' }).success).toBe(false);
    expect(
      CreateScanRequest.safeParse({ ...create, schemas: Array.from({ length: 50 }, () => 's') }).success,
    ).toBe(true);
    expect(
      CreateScanRequest.safeParse({ ...create, schemas: Array.from({ length: 51 }, () => 's') }).success,
    ).toBe(false);
    expect(
      CreateScanRequest.safeParse({ ...create, consent: { hostedNotice: false, version: SCAN_CONSENT_VERSION } }).success,
    ).toBe(false);
    expect(
      CreateScanRequest.safeParse({ ...create, consent: { hostedNotice: true, version: SCAN_CONSENT_VERSION - 1 } }).success,
    ).toBe(false);
  });
  const scan = {
    id: UUID, workspaceId: UUID, datasourceId: UUID, origin: 'hosted', label: 'x', dialect: 'tsql',
    status: 'parsing', objectCount: null, errorCode: null, createdAt: NOW, finishedAt: null, expiresAt: NOW,
  };
  it('validates summary, step and get responses', () => {
    expect(ScanSummary.safeParse(scan).success).toBe(true);
    expect(ScanStepResponse.safeParse({ scan, next: 'parse' }).success).toBe(true);
    expect(ScanStepResponse.safeParse({ scan, next: null }).success).toBe(true);
    expect(ScanStepResponse.safeParse({ scan, next: 'done' }).success).toBe(false);
    expect(GetScanResponse.safeParse({ scan }).success).toBe(true);
    expect(GetScanResponse.safeParse({ scan, downloadUrl: 'nope' }).success).toBe(false);
    // Statuses match the noesis_lineage_scans check constraint (spec §7).
    expect(ScanSummary.safeParse({ ...scan, status: 'reading' }).success).toBe(true);
    expect(ScanSummary.safeParse({ ...scan, status: 'ready' }).success).toBe(true);
    expect(ScanSummary.safeParse({ ...scan, status: 'succeeded' }).success).toBe(false);
    // Uploaded scans have no datasource.
    expect(ScanSummary.safeParse({ ...scan, origin: 'upload', datasourceId: null, dialect: null }).success).toBe(true);
  });
  it('ImportScanRequest carries workspace, label and file metadata', () => {
    const body = { workspaceId: UUID, label: 'Sales', sizeBytes: 10, sha256: H, schemaVersion: 1, objectCount: 1 };
    expect(ImportScanRequest.safeParse(body).success).toBe(true);
    expect(ImportScanRequest.safeParse({ ...body, label: '' }).success).toBe(false);
    expect(ImportScanRequest.safeParse({ ...body, sizeBytes: 20_971_521 }).success).toBe(false);
    expect(ImportScanRequest.safeParse({ ...body, visibility: 'public' }).success).toBe(false);
  });
  it('validates parse job shapes', () => {
    const req = {
      jobId: UUID, dialect: 'tsql', catalogUrl: 'https://x.test/c', resultUploadUrl: 'https://x.test/r',
      maxModules: 100,
    };
    expect(ParseJobRequest.safeParse(req).success).toBe(true);
    expect(ParseJobRequest.safeParse({ ...req, maxModules: 0 }).success).toBe(false);
    expect(ParseJobRequest.safeParse({ ...req, maxModules: 5_000 }).success).toBe(true);
    expect(ParseJobRequest.safeParse({ ...req, maxModules: 5_001 }).success).toBe(false);
    expect(ParseJobRequest.safeParse({ ...req, dialect: 'x' }).success).toBe(false);
    expect(
      ParseJobResponse.safeParse({
        jobId: UUID, ok: true, objectCount: 3, parseSummary: { ok: 3, partial: 0, failed: 0 },
      }).success,
    ).toBe(true);
  });
});

describe('lineage platform error codes', () => {
  it('registers the codes with the specified statuses', () => {
    const expected = {
      consent_required: 400, plan_limit_exceeded: 403, scan_in_progress: 409, catalog_too_large: 413,
      datasource_type_unsupported: 422, parse_failed: 502, parse_timeout: 504,
    };
    for (const [code, status] of Object.entries(expected)) {
      expect(ApiErrorCode.safeParse(code).success).toBe(true);
      expect(LINEAGE_ERRORS[code as keyof typeof LINEAGE_ERRORS].status).toBe(status);
    }
  });
});
