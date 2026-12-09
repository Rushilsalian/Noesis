import { beforeEach, describe, expect, it, vi } from 'vitest';

const signOut = vi.fn();
vi.mock('@noesis/auth/handlers', () => ({
  handleSignOutPost: async (request: Request, redirectPath = '/') => {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) {
      return Response.json({ error: { code: 'forbidden', message: 'Cross-origin request rejected.' } }, { status: 403 });
    }
    await signOut();
    return Response.redirect(new URL(redirectPath, request.url), 303);
  },
}));

import { POST } from './route';

function req(headers: Record<string, string> = {}) {
  return new Request('https://app.example.com/auth/sign-out', { method: 'POST', headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  signOut.mockResolvedValue(undefined);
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
