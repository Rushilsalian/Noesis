import { describe, expect, it, vi } from 'vitest';

const fromMock = vi.fn();
vi.mock('@noesis/db/service', () => ({
  createServiceSupabase: () => ({
    from: fromMock,
  }),
}));

import { listStudioWaitlistEntries } from './waitlist-admin';

describe('listStudioWaitlistEntries', () => {
  it('returns waitlist rows from service client', async () => {
    const sample = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        product_slug: 'terra',
        email: 'user@example.com',
        name: 'Test User',
        company: 'Acme',
        role: 'Analyst',
        source: 'product-page',
        consent: true,
        created_at: '2026-12-07T10:00:00.000Z',
      },
    ];
    fromMock.mockReturnValue({
      select: () => ({
        order: () => ({
          limit: async () => ({ data: sample, error: null }),
        }),
      }),
    });

    const rows = await listStudioWaitlistEntries();
    expect(rows).toEqual(sample);
  });
});
