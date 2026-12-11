import { describe, expect, it, vi } from 'vitest';
import { createSnowflakeConnector } from './snowflake';

const target = { host: 'org.snowflakecomputing.com', database: 'DB', schema: 'PUBLIC', warehouse: 'WH', user: 'RO', token: 'pat' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const first = (partitions: number, data: unknown[][]) =>
  json({
    statementHandle: 'handle/1',
    resultSetMetaData: { rowType: [{ name: 'A' }], partitionInfo: Array.from({ length: partitions }, () => ({ rowCount: data.length })) },
    data,
  });
const opts = (maxRows: number) => ({ timeoutMs: 5000, maxRows });

describe('snowflake result partitions', () => {
  it('fetches every partition in order through the same fetch', async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first(3, [['1'], ['2']]))
      .mockResolvedValueOnce(json({ data: [['3'], ['4']] }))
      .mockResolvedValueOnce(json({ data: [['5']] }));
    const r = await createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(100));
    expect(r.rows).toEqual([['1'], ['2'], ['3'], ['4'], ['5']]);
    expect(r.truncated).toBe(false);
    const urls = f.mock.calls.map((c) => String(c[0]));
    expect(urls[1]).toBe('https://org.snowflakecomputing.com/api/v2/statements/handle%2F1?partition=1');
    expect(urls[2]).toContain('partition=2');
    expect((f.mock.calls[1]?.[1] as RequestInit).method).toBe('GET');
  });

  it('stops at the row cap, reports truncation and does not fetch later partitions', async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first(3, [['1'], ['2']]))
      .mockResolvedValueOnce(json({ data: [['3'], ['4']] }))
      .mockResolvedValueOnce(json({ data: [['5']] }));
    const r = await createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(3));
    expect(r.rows).toEqual([['1'], ['2'], ['3']]);
    expect(r.truncated).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('a single partition makes no extra request', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(first(1, [['1']]));
    const r = await createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(10));
    expect(r.rows).toEqual([['1']]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('maps a failed partition fetch to a coded error', async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first(2, [['1']]))
      .mockResolvedValueOnce(new Response('x', { status: 500 }));
    await expect(createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(10))).rejects.toMatchObject({
      code: 'query_failed',
    });
  });
});
