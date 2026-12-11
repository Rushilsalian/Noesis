import { describe, expect, it, vi } from 'vitest';
import { createSnowflakeConnector } from './snowflake';

const target = { host: 'org.snowflakecomputing.com', database: 'DB', schema: 'PUBLIC', warehouse: 'WH', user: 'RO', token: 'pat' };
const HANDLE = '01b2c3d4-0000-1234-abcd-0123456789ab';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const first = (partitions: number, data: unknown[][]) =>
  json({
    statementHandle: HANDLE,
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
    expect(urls[1]).toBe(`https://org.snowflakecomputing.com/api/v2/statements/${HANDLE}?partition=1`);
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

  it('never follows redirects and treats a 3xx as query_failed', async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first(2, [['1']]))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }));
    await expect(createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(10))).rejects.toMatchObject({
      code: 'query_failed',
    });
    for (const call of f.mock.calls) expect((call[1] as RequestInit).redirect).toBe('error');
    const g = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 301 }));
    await expect(createSnowflakeConnector(target, g).execute({ sql: 'SELECT 1', parameters: [] }, opts(10))).rejects.toMatchObject({
      code: 'query_failed',
    });
  });

  it('treats a 202 (async statement) as query_failed', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ statementHandle: HANDLE }, 202));
    await expect(createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(10))).rejects.toMatchObject({
      code: 'query_failed',
    });
  });

  it('rejects a statement handle that is not a plain id, before any partition request', async () => {
    for (const bad of ['..', '../x', 'a/b', 'a?b=1', '']) {
      const f = vi.fn<typeof fetch>().mockResolvedValueOnce(
        json({ statementHandle: bad, resultSetMetaData: { rowType: [{ name: 'A' }], partitionInfo: [{}, {}] }, data: [['1']] }),
      );
      await expect(createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(10))).rejects.toMatchObject({
        code: 'query_failed',
      });
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it('ignores a partitionInfo that is not an array', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(
      json({ statementHandle: HANDLE, resultSetMetaData: { rowType: [{ name: 'A' }], partitionInfo: { length: 50 } }, data: [['1']] }),
    );
    const r = await createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(10));
    expect(r.rows).toEqual([['1']]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('stops at the partition ceiling and reports truncation', async () => {
    const f = vi.fn<typeof fetch>().mockImplementation(async (_u, init) =>
      (init as RequestInit).method === 'POST' ? first(5_000, [['1']]) : json({ data: [['x']] }),
    );
    const r = await createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, opts(1_000_000));
    expect(r.truncated).toBe(true);
    expect(f).toHaveBeenCalledTimes(1_000);
  });

  it('stops between partitions when the deadline has aborted', async () => {
    const ac = new AbortController();
    const f = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first(5, [['1']]))
      .mockImplementationOnce(async () => {
        ac.abort();
        return json({ data: [['2']] });
      });
    await expect(
      createSnowflakeConnector(target, f).execute({ sql: 'SELECT 1', parameters: [] }, { ...opts(10), signal: ac.signal }),
    ).rejects.toMatchObject({ code: 'query_timeout' });
    expect(f).toHaveBeenCalledTimes(2);
  });
});
