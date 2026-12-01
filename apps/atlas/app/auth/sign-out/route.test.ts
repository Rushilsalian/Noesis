import { beforeEach, describe, expect, it, vi } from 'vitest';

const signOut = vi.fn();
const createClient = vi.fn();
vi.mock('@noesis/db/server', () => ({ createServerSupabase: () => createClient() }));

import { POST } from './route';

const post = (origin?: string) =>
  new Request('https://atlas.test/auth/sign-out', {
    method: 'POST',
    headers: origin === undefined ? {} : { origin },
  });

describe('POST /auth/sign-out', () => {
  beforeEach(() => {
    signOut.mockReset().mockResolvedValue({ error: null });
    createClient.mockReset().mockImplementation(async () => ({ auth: { signOut } }));
  });

  it('rejects cross-origin with a no-store ApiError 403 and does not sign out', async () => {
    const res = await POST(post('https://evil.example'));
    expect(res.status).toBe(403);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('forbidden');
    expect(signOut).not.toHaveBeenCalled();
  });
  it('rejects a null origin', async () => {
    expect((await POST(post('null'))).status).toBe(403);
  });
  it('signs out and redirects home for same origin', async () => {
    const res = await POST(post('https://atlas.test'));
    expect(signOut).toHaveBeenCalledOnce();
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://atlas.test/');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
  it('still redirects when creating the client fails', async () => {
    createClient.mockRejectedValueOnce(new Error('boom'));
    const res = await POST(post());
    expect(res.status).toBe(303);
  });
});
