import { describe, expect, it, vi } from 'vitest';
import { handleWaitlistPost, type WaitlistDeps } from './waitlist';

function makeRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://noesis-site.vercel.app/api/waitlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-real-ip': '203.0.113.10', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function makeDeps(overrides: Partial<WaitlistDeps> = {}): WaitlistDeps {
  return {
    checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, retryAfterS: 60 }),
    insertEntry: vi.fn().mockResolvedValue({ alreadyJoined: false }),
    ...overrides,
  };
}

describe('POST /api/waitlist', () => {
  it('accepts valid early-access submission against real registry', async () => {
    const deps = makeDeps();
    const res = await handleWaitlistPost(
      makeRequest({
        productSlug: 'terra',
        email: 'Partner@Example.COM',
        name: 'Asha',
        company: 'Acme Realty',
        consent: true,
      }),
      deps,
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, alreadyJoined: false });
    expect(deps.insertEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        productSlug: 'terra',
        email: 'partner@example.com',
        consent: true,
      }),
    );
  });

  it('is idempotent on duplicate submission', async () => {
    const deps = makeDeps({
      insertEntry: vi.fn().mockResolvedValue({ alreadyJoined: true }),
    });
    const res = await handleWaitlistPost(
      makeRequest({ productSlug: 'nook', email: 'dev@example.com', consent: true }),
      deps,
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, alreadyJoined: true });
  });

  it('rejects invalid email, missing consent, and malformed JSON', async () => {
    const deps = makeDeps();
    const badJson = await handleWaitlistPost(makeRequest('{bad'), deps);
    expect(badJson.status).toBe(400);

    const badEmail = await handleWaitlistPost(
      makeRequest({ productSlug: 'terra', email: 'not-an-email', consent: true }),
      deps,
    );
    expect(badEmail.status).toBe(400);

    const noConsent = await handleWaitlistPost(
      makeRequest({ productSlug: 'terra', email: 'a@b.com', consent: false }),
      deps,
    );
    expect(noConsent.status).toBe(400);
    expect(deps.insertEntry).not.toHaveBeenCalled();
  });

  it('rejects unknown or live products using real registry', async () => {
    const deps = makeDeps();
    const unknown = await handleWaitlistPost(
      makeRequest({ productSlug: 'nonexistent', email: 'a@b.com', consent: true }),
      deps,
    );
    expect(unknown.status).toBe(400);

    const liveProd = await handleWaitlistPost(
      makeRequest({ productSlug: 'embed', email: 'a@b.com', consent: true }),
      deps,
    );
    expect(liveProd.status).toBe(400);
    expect(deps.insertEntry).not.toHaveBeenCalled();
  });

  it('drops honeypot submissions silently without touching DB', async () => {
    const deps = makeDeps();
    const res = await handleWaitlistPost(
      makeRequest({
        productSlug: 'patchwire',
        email: 'bot@example.com',
        consent: true,
        website: 'https://spam.example',
      }),
      deps,
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, alreadyJoined: false });
    expect(deps.insertEntry).not.toHaveBeenCalled();
    expect(deps.checkRateLimit).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when rate limited', async () => {
    const deps = makeDeps({
      checkRateLimit: vi.fn().mockResolvedValue({ allowed: false, retryAfterS: 42 }),
    });
    const res = await handleWaitlistPost(
      makeRequest({ productSlug: 'tandem', email: 'a@b.com', consent: true }),
      deps,
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('42');
    expect(deps.insertEntry).not.toHaveBeenCalled();
  });
});

