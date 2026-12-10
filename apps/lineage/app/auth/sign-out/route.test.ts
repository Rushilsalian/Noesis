import { beforeEach, describe, expect, it, vi } from 'vitest';

const revokeSessionByToken = vi.fn();
vi.mock('@noesis/auth/handlers', () => ({
  handleSignOutPost: async (request: Request, redirectPath = '/') => {
    const origin = request.headers.get('origin');
    if (origin === 'null' || (origin && origin !== new URL(request.url).origin)) {
      return Response.json(
        { error: { code: 'forbidden', message: 'Cross-origin request rejected.' } },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    await revokeSessionByToken();
    const res = Response.redirect(new URL(redirectPath, request.url), 303);
    return new Response(res.body, {
      status: 303,
      headers: {
        location: new URL(redirectPath, request.url).toString(),
        'Cache-Control': 'no-store',
      },
    });
  },
}));

import { POST } from './route';

const post = (origin?: string) =>
  new Request('https://lineage.test/auth/sign-out', {
    method: 'POST',
    headers: origin === undefined ? {} : { origin },
  });

describe('POST /auth/sign-out', () => {
  beforeEach(() => {
    revokeSessionByToken.mockReset().mockResolvedValue(undefined);
  });

  it('rejects cross-origin with a no-store ApiError 403 and does not sign out', async () => {
    const res = await POST(post('https://evil.example'));
    expect(res.status).toBe(403);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('forbidden');
    expect(revokeSessionByToken).not.toHaveBeenCalled();
  });

  it('rejects a null origin', async () => {
    expect((await POST(post('null'))).status).toBe(403);
  });

  it('signs out and redirects home for same origin', async () => {
    const res = await POST(post('https://lineage.test'));
    expect(revokeSessionByToken).toHaveBeenCalledOnce();
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://lineage.test/');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});
