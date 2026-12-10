import { describe, expect, it, vi } from 'vitest';
import { LEGACY_MOUNT_SUNSET, legacyMount } from '../deprecation';

const ok = vi.fn<(request: Request) => Promise<Response>>(async () => new Response('ok', { status: 200 }));

describe('legacyMount', () => {
  it('passes through unchanged before the sunset date', async () => {
    const handler = legacyMount(ok, { now: () => new Date('2027-06-09T23:59:59Z') });
    const res = await handler(new Request('https://app.example.com/x'));
    expect(res.status).toBe(200);
    expect(ok).toHaveBeenCalledOnce();
  });

  it('returns 410 with an upgrade message from the sunset date on, without calling the handler', async () => {
    ok.mockClear();
    const handler = legacyMount(ok, { now: () => LEGACY_MOUNT_SUNSET });
    const res = await handler(new Request('https://app.example.com/x'));
    expect(res.status).toBe(410);
    const body = (await res.json()) as { error: { message: string } };
    expect(body.error.message).toContain('Upgrade');
    expect(body.error.message).toContain('lineage.usenoesis.dev');
    expect(ok).not.toHaveBeenCalled();
  });

  it('sunset is 2027-06-10', () => {
    expect(LEGACY_MOUNT_SUNSET.toISOString()).toBe('2027-06-10T00:00:00.000Z');
  });
});
