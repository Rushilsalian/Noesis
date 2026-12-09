import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DATASET, USER, WS, datasetRow, makeFakeDb, type Call, type Reply } from '../../../../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { POST } from './route';

let role: string | null;
let fake: ReturnType<typeof makeFakeDb>;

const replies = (c: Call): Reply => {
  if (c.table === 'noesis_workspace_members') return { data: role ? { role } : null };
  if (c.table === 'noesis_datasets') return { data: datasetRow() };
  return { data: null };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  fake = makeFakeDb(replies);
  h.db = fake.db;
});

describe('POST /api/v1/dashboards/generate', () => {
  it('enforces origin guard, validation, and unconfigured 503', async () => {
    const cross = await POST(
      new Request('https://app.example.com/api/v1/dashboards/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://evil.com' },
        body: JSON.stringify({ workspaceId: WS, datasetId: DATASET, prompt: 'Revenue KPI' }),
      }),
    );
    expect(cross.status).toBe(403);

    const bad = await POST(
      new Request('https://app.example.com/api/v1/dashboards/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ workspaceId: WS, datasetId: DATASET, prompt: 'no' }),
      }),
    );
    expect(bad.status).toBe(400);

    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('OLLAMA_BASE_URL', '');
    vi.stubEnv('AI_BASE_URL', '');
    vi.stubEnv('NOESIS_AI_PROVIDER', '');
    vi.stubEnv('OPENAI_API_KEY', '');
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const unconf = await POST(
      new Request('https://app.example.com/api/v1/dashboards/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ workspaceId: WS, datasetId: DATASET, prompt: 'Monthly order count by region' }),
      }),
    );
    expect(unconf.status).toBe(503);
    expect((await unconf.json()).error.code).toBe('ai_unconfigured');
  });
});
