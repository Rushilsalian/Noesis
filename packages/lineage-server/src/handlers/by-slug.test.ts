import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OTHER,
  REPORT_ID,
  SLUG,
  USER,
  makeFakeService,
  type Call,
  type Reply,
} from '../test-fakes';

const h = vi.hoisted(() => ({ service: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { createReportBySlugHandlers } from '.';
const { GET } = createReportBySlugHandlers();

const row = (over: Record<string, unknown> = {}) => ({
  id: REPORT_ID,
  title: 'T',
  visibility: 'unlisted',
  share_slug: SLUG,
  object_count: 4,
  schema_version: 1,
  created_at: '2026-12-01T00:00:00+00:00',
  owner_id: USER,
  storage_path: `reports/${USER}/${REPORT_ID}.json`,
  status: 'ready',
  size_bytes: 10,
  sha256: 'a'.repeat(64),
  ...over,
});

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;

const call = (slug = SLUG) =>
  GET(new Request(`https://app.example.com/api/v1/lineage/reports/by-slug/${slug}`), {
    params: Promise.resolve({ slug }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: null }, error: null });
  replies = () => ({ data: row() });
  fake = makeFakeService((c) => replies(c));
  h.service = fake.client;
  fake.storage.createSignedUrl.mockResolvedValue({
    data: { signedUrl: 'https://x.supabase.co/storage/v1/object/sign/noesis-lineage/p?token=t' },
    error: null,
  });
});

describe('GET /api/v1/lineage/reports/by-slug/:slug', () => {
  it('anonymous can open an unlisted ready report, noindex, 300s signed URL, no owner leak', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(fake.storage.createSignedUrl).toHaveBeenCalledWith(row().storage_path, 300);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain(USER);
    expect(text).not.toContain('storage_path');
    expect(text).toContain('downloadUrl');
  });

  it('public reports are also noindex', async () => {
    replies = () => ({ data: row({ visibility: 'public' }) });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('private report: 404 (not 403) for anonymous and for another user', async () => {
    replies = () => ({ data: row({ visibility: 'private' }) });
    const anon = await call();
    expect(anon.status).toBe(404);
    h.getUser.mockResolvedValue({ data: { user: { id: OTHER } }, error: null });
    const other = await call();
    expect(other.status).toBe(404);
    expect((await other.json()).error.code).toBe('not_found');
    expect(fake.storage.createSignedUrl).not.toHaveBeenCalled();
  });

  it('private report is visible to its owner', async () => {
    replies = () => ({ data: row({ visibility: 'private' }) });
    h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('pending report is 404 even for its owner', async () => {
    replies = () => ({ data: row({ status: 'pending' }) });
    h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
    expect((await call()).status).toBe(404);
  });

  it('unknown slug is 404; malformed slug is 404 without touching the DB', async () => {
    replies = () => ({ data: null });
    expect((await call()).status).toBe(404);
    fake.calls.length = 0;
    expect((await call('short')).status).toBe(404);
    expect(fake.calls).toHaveLength(0);
  });

  it('selects explicit columns, never *', async () => {
    await call();
    expect(fake.calls[0]?.columns).not.toBe('*');
    expect(fake.calls[0]?.filters).toContainEqual(['eq:share_slug', SLUG]);
  });
});
