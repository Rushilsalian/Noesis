import { describe, expect, it } from 'vitest';
import { scrubSentryEvent } from './sentry-scrub';

describe('scrubSentryEvent', () => {
  it('filters sensitive headers, query params, request body, and user PII', () => {
    const scrubbed = scrubSentryEvent({
      request: {
        headers: {
          authorization: 'Bearer nk_secret',
          cookie: 'sb=abc',
          'x-razorpay-signature': 'sig123',
          'user-agent': 'vitest',
        },
        url: 'https://noesis.test/api/v1/embed?token=eyJabc&dashboard=d1',
        query_string: 'token=eyJabc&page=1',
        data: { rawSql: 'SELECT 1' },
      },
      user: { id: 'u-1', email: 'a@b.com', ip_address: '1.2.3.4' },
      extra: { nested: { apiKey: 'secret', token: 'tok', safeId: '123' } },
    });

    expect(scrubbed.request?.headers).toEqual({
      authorization: '[Filtered]',
      cookie: '[Filtered]',
      'x-razorpay-signature': '[Filtered]',
      'user-agent': 'vitest',
    });
    expect(scrubbed.request?.url).toBe('https://noesis.test/api/v1/embed?token=%5BFiltered%5D&dashboard=d1');
    expect(scrubbed.request?.query_string).toBe('token=%5BFiltered%5D&page=1');
    expect(scrubbed.request?.data).toBeUndefined();
    expect(scrubbed.user).toEqual({ id: 'u-1' });
    expect(scrubbed.extra).toEqual({ nested: { apiKey: '[Filtered]', token: '[Filtered]', safeId: '123' } });
  });
});
