import { describe, expect, it, vi } from 'vitest';
import { explainError } from './guidance';
import { ToolError, apiBaseUrl, mintEmbedToken } from './mint';
import { TOOLS, callTool } from './server';
import { embedSnippet } from './snippets';

const KEY = `nk_${'A'.repeat(43)}`;
const DASH = '6f1c2b0e-8a4d-4f5e-9b7a-2c3d4e5f6a7b';

function fakeFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe('mintEmbedToken', () => {
  it('posts to the public route with the bearer key, no Origin, default TTL', async () => {
    const f = fakeFetch(200, { token: 'tok', expiresAt: '2026-12-10T00:05:00.000Z', dashboardId: DASH });
    const out = await mintEmbedToken({ dashboardId: DASH, tenantValue: 'acme' }, { env: { NOESIS_API_KEY: KEY }, fetch: f });
    expect(out.token).toBe('tok');
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe('https://app.usenoesis.dev/api/v1/embed-tokens');
    const headers = init!.headers as Record<string, string>;
    expect(headers['authorization']).toBe(`Bearer ${KEY}`);
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain('origin');
    expect(JSON.parse(String(init!.body))).toMatchObject({ dashboardId: DASH, tenantValue: 'acme', expiresIn: 300 });
  });

  it.each([
    [{ dashboardId: 'nope', tenantValue: 'a' }, 'dashboardId'],
    [{ dashboardId: DASH, tenantValue: 'a', expiresIn: 3600 }, 'expiresIn'],
    [{ dashboardId: DASH, tenantValue: ' a ' }, 'tenantValue'],
    [{ dashboardId: DASH, tenantValue: 'a', allowedFilters: ['region'], fixedFilters: { region: 'eu' } }, 'fixedFilters'],
  ])('rejects invalid input %#', async (input, path) => {
    const f = fakeFetch(200, {});
    await expect(mintEmbedToken(input, { env: { NOESIS_API_KEY: KEY }, fetch: f })).rejects.toThrow(path);
    expect(f).not.toHaveBeenCalled();
  });

  it('requires a well-formed key from env', async () => {
    const f = fakeFetch(200, {});
    await expect(mintEmbedToken({ dashboardId: DASH, tenantValue: 'a' }, { env: {}, fetch: f })).rejects.toThrow('NOESIS_API_KEY');
    await expect(mintEmbedToken({ dashboardId: DASH, tenantValue: 'a' }, { env: { NOESIS_API_KEY: 'sk_x' }, fetch: f })).rejects.toThrow('nk_');
  });

  it('maps API errors without leaking the key', async () => {
    const f = fakeFetch(401, { error: { code: 'invalid_api_key', message: 'The API key is not valid', requestId: 'r1' } });
    const err = await mintEmbedToken({ dashboardId: DASH, tenantValue: 1 }, { env: { NOESIS_API_KEY: KEY }, fetch: f }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toContain('invalid_api_key');
    expect((err as Error).message).not.toContain(KEY);
  });

  it('only allows https (or http on localhost)', () => {
    expect(apiBaseUrl({ NOESIS_API_URL: 'http://localhost:3000/x' })).toBe('http://localhost:3000');
    expect(() => apiBaseUrl({ NOESIS_API_URL: 'http://evil.example' })).toThrow('https');
  });
});

describe('embedSnippet', () => {
  it('keeps the key and tenant on the server for Next.js', () => {
    const out = embedSnippet({ framework: 'nextjs-app-router', dashboardId: DASH, tenantExpr: 'user.orgId' });
    const server = out.files.find((f) => f.path === 'lib/noesis.ts')!;
    expect(server.code).toContain("import 'server-only'");
    expect(server.code).toContain('tenantValue: user.orgId');
    const client = out.files.find((f) => f.path.endsWith('.tsx'))!;
    expect(client.code).not.toContain('NOESIS_API_KEY');
    expect(client.code).toContain(DASH);
  });

  it('rejects code-injection in tenantExpr and bad ids', () => {
    expect(() => embedSnippet({ framework: 'react', dashboardId: DASH, tenantExpr: 'req.body.tenant); evil(' })).toThrow('tenantExpr');
    expect(() => embedSnippet({ framework: 'react', dashboardId: 'x' })).toThrow('UUID');
  });
});

describe('server', () => {
  it('lists four tools with object schemas', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['embed_mint_token', 'embed_snippet', 'embed_explain_error', 'embed_checklist']);
    for (const t of TOOLS) expect(t.inputSchema.type).toBe('object');
  });

  it('returns isError for tool errors and unknown tools', async () => {
    const deps = { env: {}, fetch: fakeFetch(200, {}) };
    expect((await callTool('embed_mint_token', { dashboardId: DASH, tenantValue: 'a' }, deps)).isError).toBe(true);
    expect((await callTool('nope', {}, deps)).isError).toBe(true);
    const ok = await callTool('embed_explain_error', { code: 'origin_not_allowed' }, deps);
    expect(ok.isError).toBeUndefined();
  });

  it('explains every catalogued error', () => {
    expect(explainError('origin_not_allowed').status).toBe(403);
    expect(() => explainError('teapot')).toThrow('Unknown');
  });
});
