import { beforeEach, describe, expect, it, vi } from 'vitest';

const signOut = vi.fn();
vi.mock('@noesis/db/server', () => ({
  createServerSupabase: async () => ({ auth: { signOut } }),
}));

import { POST } from './route';

function req(headers: Record<string, string> = {}) {
  return new Request('https://app.example.com/auth/sign-out', { method: 'POST', headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  signOut.mockResolvedValue({ error: null });
});

describe('POST /auth/sign-out', () => {
  it('signs out and 303s home', async () => {
    const res = await POST(req({ origin: 'https://app.example.com' }));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://app.example.com/');
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('rejects cross-origin without signing out', async () => {
    const res = await POST(req({ origin: 'https://evil.com' }));
    expect(res.status).toBe(403);
    expect(signOut).not.toHaveBeenCalled();
  });
});
