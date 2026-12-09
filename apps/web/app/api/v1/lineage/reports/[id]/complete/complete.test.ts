import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REPORT_ID,
  USER,
  makeFakeService,
  type Call,
  type Reply,
} from '../../../../../../../lib/server/lineage/test-fakes';
import { sha256Hex } from '../../../../../../../lib/server/lineage/generators';

const h = vi.hoisted(() => ({ service: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { POST } from './route';

const H = 'a'.repeat(64);
const graph = {
  schemaVersion: 1,
  meta: {
    toolVersion: '0.1.0',
    scannedAt: '2026-12-01T10:00:00Z',
    serverVersionHash: H,
    databaseHash: H,
    objectCounts: { tables: 0, views: 0, procedures: 0, functions: 0 },
    parseSummary: { ok: 0, partial: 0, failed: 0 },
  },
  nodes: [],
  edges: [],
  rules: [],
};
const goodBytes = new TextEncoder().encode(JSON.stringify(graph));
const PATH = `reports/${USER}/${REPORT_ID}.json`;

const row = (over: Record<string, unknown> = {}) => ({
  id: REPORT_ID,
  title: 'T',
  visibility: 'unlisted',
  share_slug: 'aB3dE5gH7jK9mN1pQ3sT5u',
  object_count: 0,
  schema_version: 1,
  created_at: '2026-12-01T00:00:00+00:00',
  owner_id: USER,
  storage_path: PATH,
  status: 'pending',
  size_bytes: goodBytes.byteLength,
  sha256: sha256Hex(goodBytes),
  ...over,
});

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;

const call = (headers: Record<string, string> = {}, id = REPORT_ID) =>
  POST(
    new Request(`https://app.example.com/api/v1/lineage/reports/${id}/complete`, {
      method: 'POST',
      headers,
    }),
    { params: Promise.resolve({ id }) },
  );

const download = (bytes: Uint8Array) =>
  fake.storage.download.mockResolvedValue({ data: new Blob([bytes as BlobPart]), error: null });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  replies = (c) => (c.op === 'select' || c.op === 'update' ? { data: row() } : {});
  fake = makeFakeService((c) => replies(c));
  h.service = fake.client;
  fake.storage.remove.mockResolvedValue({ data: [], error: null });
  download(goodBytes);
});

describe('POST /api/v1/lineage/reports/:id/complete', () => {
  it('401 before any DB or storage work', async () => {
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await call()).status).toBe(401);
    expect(fake.calls).toHaveLength(0);
    expect(fake.storage.download).not.toHaveBeenCalled();
  });

  it('403 on cross origin', async () => {
    expect((await call({ origin: 'https://evil.com' })).status).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });

  it('404 (not 403) for a report the caller does not own; lookup is owner-scoped', async () => {
    replies = () => ({ data: null });
    const res = await call();
    expect(res.status).toBe(404);
    expect(fake.calls[0]?.filters).toContainEqual(['eq:owner_id', USER]);
    expect(fake.storage.download).not.toHaveBeenCalled();
  });

  it('marks ready when size, sha256 and schema all check out', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    const [upd] = fake.ops('noesis_lineage_reports', 'update');
    expect(upd?.values).toEqual({ status: 'ready', object_count: 0, schema_version: 1 });
    expect(upd?.filters).toContainEqual(['eq:owner_id', USER]);
    expect(fake.storage.remove).not.toHaveBeenCalled();
  });

  it('overwrites the client-supplied object_count with the verified node count', async () => {
    const two = {
      ...graph,
      nodes: [
        { id: '[dbo].[a]', type: 'table', schema: 'dbo', name: 'a' },
        { id: '[dbo].[b]', type: 'table', schema: 'dbo', name: 'b' },
      ],
    };
    const bytes = new TextEncoder().encode(JSON.stringify(two));
    replies = (c) =>
      c.op === 'select'
        ? { data: row({ object_count: 999, size_bytes: bytes.byteLength, sha256: sha256Hex(bytes) }) }
        : { data: row() };
    download(bytes);
    const res = await call();
    expect(res.status).toBe(200);
    const [upd] = fake.ops('noesis_lineage_reports', 'update');
    expect(upd?.values).toMatchObject({ object_count: 2, schema_version: 1 });
  });

  it('is idempotent for an already ready report', async () => {
    replies = () => ({ data: row({ status: 'ready' }) });
    expect((await call()).status).toBe(200);
    expect(fake.storage.download).not.toHaveBeenCalled();
  });

  it('sha256 mismatch deletes object and row, 400 invalid_graph', async () => {
    replies = (c) => (c.op === 'select' ? { data: row({ sha256: 'b'.repeat(64) }) } : {});
    const res = await call();
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_graph');
    expect(fake.storage.remove).toHaveBeenCalledWith([PATH]);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(1);
    expect(fake.ops('noesis_lineage_reports', 'update')).toHaveLength(0);
  });

  it('size mismatch deletes object and row', async () => {
    replies = (c) => (c.op === 'select' ? { data: row({ size_bytes: 5 }) } : {});
    const res = await call();
    expect(res.status).toBe(400);
    expect(fake.storage.remove).toHaveBeenCalledWith([PATH]);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(1);
  });

  it('valid sha but schema-invalid JSON deletes object and row', async () => {
    const bad = new TextEncoder().encode(JSON.stringify({ schemaVersion: 1, nodes: 'x' }));
    replies = (c) =>
      c.op === 'select' ? { data: row({ size_bytes: bad.byteLength, sha256: sha256Hex(bad) }) } : {};
    download(bad);
    const res = await call();
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_graph');
    expect(fake.storage.remove).toHaveBeenCalledWith([PATH]);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(1);
  });

  it('non-JSON content deletes object and row', async () => {
    const bad = new TextEncoder().encode('not json');
    replies = (c) =>
      c.op === 'select' ? { data: row({ size_bytes: bad.byteLength, sha256: sha256Hex(bad) }) } : {};
    download(bad);
    expect((await call()).status).toBe(400);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(1);
  });

  it('missing upload keeps the row (cron cleans it) and returns 400', async () => {
    fake.storage.download.mockResolvedValue({ data: null, error: { message: 'Object not found' } });
    const res = await call();
    expect(res.status).toBe(400);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(0);
  });

  it('logs no graph content', async () => {
    replies = (c) => (c.op === 'select' ? { data: row({ sha256: 'b'.repeat(64) }) } : {});
    await call();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('toolVersion');
  });
});
