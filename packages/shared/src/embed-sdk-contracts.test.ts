import { describe, expect, it } from 'vitest';
import {
  ApiErrorCode,
  CreateApiKeyResponse,
  CreateEmbedOriginRequest,
  EMBED_ERRORS,
  EmbedClaims,
  EmbedDashboard,
  EmbedJwtHeader,
  EmbedOrigin,
  EmbedQueryRequest,
  MintTokenRequest,
  TenantValue,
} from './index';

const U = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const KEY = `nk_${'a'.repeat(43)}`;

describe('TenantValue', () => {
  it.each(['acme', 'Acme Corp', '12', 'ácme', 'a'.repeat(128)])('accepts %s', (v) => {
    expect(TenantValue.safeParse(v).success).toBe(true);
  });
  it('accepts safe integers', () => {
    expect(TenantValue.safeParse(42).success).toBe(true);
    expect(TenantValue.safeParse(-7).success).toBe(true);
  });
  it.each([
    '',
    ' acme',
    'acme ',
    'ac\nme',
    'ac\u0000me',
    'ac​me',
    'ac‮me',
    'a'.repeat(129),
  ])('rejects %j', (v) => {
    expect(TenantValue.safeParse(v).success).toBe(false);
  });
  it('rejects unsafe or non-integer numbers and other types', () => {
    expect(TenantValue.safeParse(1.5).success).toBe(false);
    expect(TenantValue.safeParse(2 ** 53).success).toBe(false);
    expect(TenantValue.safeParse(Number.NaN).success).toBe(false);
    expect(TenantValue.safeParse(null).success).toBe(false);
    expect(TenantValue.safeParse({}).success).toBe(false);
  });
});

describe('EmbedOrigin', () => {
  it.each([
    'https://app.example.com',
    'https://app.example.com:8443',
    'http://localhost',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
  ])('accepts %s', (o) => {
    expect(EmbedOrigin.safeParse(o).success).toBe(true);
  });
  it.each([
    'https://app.example.com/',
    'https://app.example.com/path',
    'https://APP.example.com',
    'https://*.example.com',
    'http://example.com',
    'http://localhost.evil.com',
    'https://user@example.com',
    'https://example.com:99999',
    'https://example.com:0',
    'ftp://example.com',
    'example.com',
    '',
  ])('rejects %s', (o) => {
    expect(EmbedOrigin.safeParse(o).success).toBe(false);
  });
  it('CreateEmbedOriginRequest is strict', () => {
    expect(
      CreateEmbedOriginRequest.safeParse({ workspaceId: U(1), origin: 'https://a.example.com' })
        .success,
    ).toBe(true);
    expect(
      CreateEmbedOriginRequest.safeParse({
        workspaceId: U(1),
        origin: 'https://a.example.com',
        extra: 1,
      }).success,
    ).toBe(false);
  });
});

describe('CreateApiKeyResponse', () => {
  const summary = {
    id: U(1),
    name: 'prod',
    prefix: 'nk_aaaaaaaa',
    scopes: ['embed:mint'],
    createdAt: '2026-12-02T00:00:00Z',
    createdBy: U(2),
    lastUsedAt: null,
    revokedAt: null,
  };
  it('accepts a well-formed key', () => {
    expect(CreateApiKeyResponse.safeParse({ key: summary, plaintext: KEY }).success).toBe(true);
  });
  it('rejects malformed plaintext and unknown scopes', () => {
    expect(CreateApiKeyResponse.safeParse({ key: summary, plaintext: 'nk_short' }).success).toBe(
      false,
    );
    expect(
      CreateApiKeyResponse.safeParse({
        key: { ...summary, scopes: ['admin'] },
        plaintext: KEY,
      }).success,
    ).toBe(false);
  });
});

describe('MintTokenRequest', () => {
  const base = { dashboardId: U(1), tenantValue: 'acme' };
  it('accepts the minimal request', () => {
    expect(MintTokenRequest.safeParse(base).success).toBe(true);
  });
  it('bounds expiresIn to 60-900', () => {
    expect(MintTokenRequest.safeParse({ ...base, expiresIn: 59 }).success).toBe(false);
    expect(MintTokenRequest.safeParse({ ...base, expiresIn: 901 }).success).toBe(false);
    expect(MintTokenRequest.safeParse({ ...base, expiresIn: 60 }).success).toBe(true);
    expect(MintTokenRequest.safeParse({ ...base, expiresIn: 900 }).success).toBe(true);
  });
  it('rejects a fixed filter that is also allowed', () => {
    const r = MintTokenRequest.safeParse({
      ...base,
      allowedFilters: ['region'],
      fixedFilters: { region: 'EU' },
    });
    expect(r.success).toBe(false);
  });
  it('accepts disjoint allowed and fixed filters', () => {
    const r = MintTokenRequest.safeParse({
      ...base,
      allowedFilters: ['region'],
      fixedFilters: { plan: 'pro' },
    });
    expect(r.success).toBe(true);
  });
  it('rejects more than 8 allowed or fixed filters', () => {
    const names = Array.from({ length: 9 }, (_, i) => `f${i}`);
    expect(MintTokenRequest.safeParse({ ...base, allowedFilters: names }).success).toBe(false);
    expect(
      MintTokenRequest.safeParse({
        ...base,
        fixedFilters: Object.fromEntries(names.map((n) => [n, 'x'])),
      }).success,
    ).toBe(false);
  });
  it('rejects unknown keys and bad tenant values', () => {
    expect(MintTokenRequest.safeParse({ ...base, tenant: 'x' }).success).toBe(false);
    expect(MintTokenRequest.safeParse({ ...base, tenantValue: ' acme' }).success).toBe(false);
    expect(MintTokenRequest.safeParse({ ...base, userId: '' }).success).toBe(false);
  });
});

describe('EmbedClaims', () => {
  const claims = {
    v: 1,
    iss: 'noesis:embed:production',
    aud: U(1),
    sub: 'u:user-1',
    ws: U(2),
    akid: U(3),
    tenant_value: 'acme',
    allowed_filters: ['region'],
    iat: 1_800_000_000,
    nbf: 1_800_000_000,
    exp: 1_800_000_600,
    jti: 'a'.repeat(22),
  };
  it('accepts valid claims', () => {
    expect(EmbedClaims.safeParse(claims).success).toBe(true);
    expect(EmbedClaims.safeParse({ ...claims, sub: 'anon' }).success).toBe(true);
  });
  it('rejects lifetime over 900 s, exp <= iat, and nbf != iat', () => {
    expect(EmbedClaims.safeParse({ ...claims, exp: claims.iat + 901 }).success).toBe(false);
    expect(EmbedClaims.safeParse({ ...claims, exp: claims.iat }).success).toBe(false);
    expect(EmbedClaims.safeParse({ ...claims, nbf: claims.iat + 1 }).success).toBe(false);
  });
  it('rejects wrong version, bad jti, bad sub and extra claims', () => {
    expect(EmbedClaims.safeParse({ ...claims, v: 2 }).success).toBe(false);
    expect(EmbedClaims.safeParse({ ...claims, jti: 'short' }).success).toBe(false);
    expect(EmbedClaims.safeParse({ ...claims, sub: 'someone' }).success).toBe(false);
    expect(EmbedClaims.safeParse({ ...claims, role: 'admin' }).success).toBe(false);
  });
  it('header only allows HS256 JWT with a v<n> kid', () => {
    expect(EmbedJwtHeader.safeParse({ alg: 'HS256', typ: 'JWT', kid: 'v1' }).success).toBe(true);
    expect(EmbedJwtHeader.safeParse({ alg: 'none', typ: 'JWT', kid: 'v1' }).success).toBe(false);
    expect(EmbedJwtHeader.safeParse({ alg: 'RS256', typ: 'JWT', kid: 'v1' }).success).toBe(false);
    expect(EmbedJwtHeader.safeParse({ alg: 'HS256', typ: 'JWT', kid: 'x' }).success).toBe(false);
  });
});

describe('EmbedQueryRequest', () => {
  it('accepts chart and filter_options requests', () => {
    expect(EmbedQueryRequest.safeParse({ kind: 'chart', chartId: U(1) }).success).toBe(true);
    expect(
      EmbedQueryRequest.safeParse({
        kind: 'chart',
        chartId: U(1),
        filterValues: { region: ['EU'] },
      }).success,
    ).toBe(true);
    expect(EmbedQueryRequest.safeParse({ kind: 'filter_options', filterId: 'region' }).success).toBe(
      true,
    );
  });
  it.each([
    { kind: 'chart', chartId: U(1), query: {} },
    { kind: 'chart', chartId: U(1), tenant: 'other' },
    { kind: 'chart', chartId: U(1), datasetId: U(2) },
    { kind: 'filter_options', filterId: 'region', datasetId: U(2) },
    { kind: 'preview', chartId: U(1) },
    { chartId: U(1) },
  ])('rejects %j', (body) => {
    expect(EmbedQueryRequest.safeParse(body).success).toBe(false);
  });
});

describe('EmbedDashboard', () => {
  const dash = {
    id: U(1),
    name: 'Sales',
    publishedVersion: 3,
    filters: [{ id: 'region', label: 'Region', control: 'select' }],
    charts: [
      {
        id: U(2),
        title: 'Revenue',
        type: 'kpi',
        viz: {},
        position: { x: 0, y: 0, w: 4, h: 3 },
      },
    ],
    prefetched: {},
  };
  it('accepts a public dashboard', () => {
    expect(EmbedDashboard.safeParse(dash).success).toBe(true);
  });
  it('rejects leaked internals', () => {
    const chart = { ...dash.charts[0], query: {} };
    expect(EmbedDashboard.safeParse({ ...dash, charts: [chart] }).success).toBe(false);
    const chart2 = { ...dash.charts[0], datasetId: U(9) };
    expect(EmbedDashboard.safeParse({ ...dash, charts: [chart2] }).success).toBe(false);
    const filter = { ...dash.filters[0], targets: [] };
    expect(EmbedDashboard.safeParse({ ...dash, filters: [filter] }).success).toBe(false);
  });
});

describe('embed SDK error codes', () => {
  it.each([
    ['invalid_api_key', 401],
    ['invalid_token', 401],
    ['origin_not_allowed', 403],
    ['dashboard_not_published', 409],
    ['invalid_tenant_value', 422],
  ] as const)('%s maps to %i', (code, status) => {
    expect(ApiErrorCode.safeParse(code).success).toBe(true);
    expect(EMBED_ERRORS[code].status).toBe(status);
    expect(EMBED_ERRORS[code].message.length).toBeGreaterThan(0);
  });
});
