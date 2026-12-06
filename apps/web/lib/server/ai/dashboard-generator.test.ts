import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => null }));

import {
  DATASET,
  USER,
  WS,
  datasetRow,
  makeFakeDb,
  type Call,
  type Reply,
} from '../embed/test-fakes';
import { resetRateLimits } from '../lineage/rate-limit';
import { setLimitStore } from '../rate-limit';
import { createMemoryStore } from '../rate-limit/memory-store';
import {
  AI_USER_HOURLY_LIMIT,
  buildAiDashboardPrompt,
  generateDashboardDraft,
  resolveAiConfig,
} from './dashboard-generator';

let role: string | null;
let dataset: Record<string, unknown> | null;
let fake: ReturnType<typeof makeFakeDb>;

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_datasets':
      return { data: dataset };
    default:
      return { data: null };
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  resetRateLimits();
  setLimitStore(createMemoryStore());
  role = 'editor';
  dataset = datasetRow({
    dimensions: [
      { name: 'region', label: 'Region', column: 'region', type: 'string' },
      { name: 'order_date', label: 'Order date', column: 'order_date', type: 'date' },
    ],
  });
  fake = makeFakeDb(replies);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ai dashboard generator', () => {
  it('resolves openrouter/ollama/openai/anthropic configs safely and returns null when keys and URLs are absent', () => {
    expect(resolveAiConfig({})).toBeNull();
    expect(resolveAiConfig({ OPENROUTER_API_KEY: 'sk-or-free' })).toEqual({
      provider: 'openrouter',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      apiKey: 'sk-or-free',
      baseURL: 'https://openrouter.ai/api/v1',
    });
    expect(resolveAiConfig({ OLLAMA_BASE_URL: 'http://localhost:11434', NOESIS_AI_MODEL: 'qwen2.5:7b' })).toEqual({
      provider: 'ollama',
      model: 'qwen2.5:7b',
      apiKey: 'ollama',
      baseURL: 'http://localhost:11434/v1',
    });
    expect(resolveAiConfig({ AI_BASE_URL: 'http://localhost:1234/v1/' })).toEqual({
      provider: 'openai_compatible',
      model: 'llama-3.3-70b-instruct',
      apiKey: 'local',
      baseURL: 'http://localhost:1234/v1',
    });
    expect(resolveAiConfig({ OPENAI_API_KEY: 'sk-test' })).toEqual({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test',
    });
    expect(resolveAiConfig({ ANTHROPIC_API_KEY: 'sk-ant', NOESIS_AI_MODEL: 'claude-test' })).toEqual({
      provider: 'anthropic',
      model: 'claude-test',
      apiKey: 'sk-ant',
    });
  });

  it('builds metadata-only prompt without datasource credentials or SQL source info', () => {
    const { system, prompt } = buildAiDashboardPrompt(
      {
        id: DATASET,
        workspaceId: WS,
        datasourceId: '99999999-9999-4999-8999-999999999999',
        name: 'Sales Orders',
        source: { schema: 'secret_schema', table: 'internal_orders_tbl' },
        dimensions: [{ name: 'region', label: 'Region', column: 'region_col', type: 'string' }],
        measures: [
          {
            name: 'revenue',
            label: 'Revenue',
            agg: 'sum',
            column: 'amount_paise',
            format: { style: 'currency', currency: 'INR', notation: 'indian', compact: false, decimals: 2 },
          },
        ],
        tenantColumn: 'secret_tenant_col',
        tenantColumnType: 'string',
        embeddable: true,
        cacheTtlSeconds: 600,
        version: 1,
      },
      { workspaceId: WS, datasetId: DATASET, prompt: 'Show revenue by region', maxCharts: 4 },
    );

    expect(system).toContain('Never output raw SQL');
    expect(prompt).toContain('Sales Orders');
    expect(prompt).toContain('revenue');
    expect(prompt).not.toContain('secret_schema');
    expect(prompt).not.toContain('internal_orders_tbl');
    expect(prompt).not.toContain('secret_tenant_col');
    expect(prompt).not.toContain('amount_paise');
  });

  it('returns 503 ai_unconfigured when no LLM API key is present and 403 for viewers', async () => {
    role = 'viewer';
    const forbidden = await generateDashboardDraft(
      USER,
      { workspaceId: WS, datasetId: DATASET, prompt: 'Revenue KPI', maxCharts: 4 },
      { db: fake.db, config: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'k' } },
    );
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.code).toBe('forbidden');

    role = 'editor';
    const unconf = await generateDashboardDraft(
      USER,
      { workspaceId: WS, datasetId: DATASET, prompt: 'Revenue KPI', maxCharts: 4 },
      { db: fake.db, config: null },
    );
    expect(unconf.ok).toBe(false);
    if (!unconf.ok) expect(unconf.code).toBe('ai_unconfigured');
  });

  it('validates generated charts against Zod + query-engine, packs layout, and warns on hallucinated fields', async () => {
    const gen = vi.fn().mockResolvedValue({
      name: 'Revenue Overview',
      charts: [
        {
          title: 'Total Revenue',
          type: 'kpi',
          dimensions: [],
          measures: ['orders'],
          sort: [],
          limit: 50,
          stacked: false,
          horizontal: false,
          showLegend: false,
        },
        {
          title: 'Monthly Trend',
          type: 'line',
          dimensions: [{ field: 'order_date', grain: 'month' }],
          measures: ['orders'],
          sort: [],
          limit: 50,
          stacked: false,
          horizontal: false,
          showLegend: true,
        },
        {
          title: 'Hallucinated Chart',
          type: 'bar',
          dimensions: [{ field: 'fake_column' }],
          measures: ['orders'],
          sort: [],
          limit: 50,
          stacked: false,
          horizontal: false,
          showLegend: true,
        },
      ],
      filters: [
        { label: 'Region', control: 'select', field: 'region' },
        { label: 'Bad date range on string', control: 'date_range', field: 'region' },
        { label: 'Order date', control: 'date_range', field: 'order_date' },
      ],
    });

    const res = await generateDashboardDraft(
      USER,
      { workspaceId: WS, datasetId: DATASET, prompt: 'Show revenue KPI and monthly trend', maxCharts: 4 },
      {
        db: fake.db,
        config: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-test' },
        generate: gen,
      },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.body.name).toBe('Revenue Overview');
    expect(res.body.charts).toHaveLength(2);
    expect(res.body.charts[0]?.position).toEqual({ x: 0, y: 0, w: 3, h: 2 });
    expect(res.body.charts[1]?.position).toEqual({ x: 3, y: 0, w: 6, h: 4 });
    expect(res.body.warnings).toHaveLength(1);
    expect(res.body.warnings[0]).toContain('Hallucinated Chart');
    expect(res.body.filters.map((f) => f.id)).toEqual(['f_region', 'f_order_date']);
  });

  it('fails with 422 ai_generation_failed if zero valid charts survive and enforces hourly rate limit', async () => {
    const genAllBad = vi.fn().mockResolvedValue({
      name: 'Broken',
      charts: [
        {
          title: 'Invalid',
          type: 'bar',
          dimensions: [{ field: 'unknown_dim' }],
          measures: ['orders'],
          sort: [],
          limit: 50,
          stacked: false,
          horizontal: false,
          showLegend: true,
        },
      ],
      filters: [],
    });

    const failed = await generateDashboardDraft(
      USER,
      { workspaceId: WS, datasetId: DATASET, prompt: 'Invalid chart test', maxCharts: 4 },
      {
        db: fake.db,
        config: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-test' },
        generate: genAllBad,
      },
    );
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.code).toBe('ai_generation_failed');

    // Exhaust user hourly limit
    for (let i = 1; i < AI_USER_HOURLY_LIMIT; i += 1) {
      await generateDashboardDraft(
        USER,
        { workspaceId: WS, datasetId: DATASET, prompt: 'Invalid chart test', maxCharts: 4 },
        {
          db: fake.db,
          config: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-test' },
          generate: genAllBad,
        },
      );
    }
    const throttled = await generateDashboardDraft(
      USER,
      { workspaceId: WS, datasetId: DATASET, prompt: 'One too many', maxCharts: 4 },
      {
        db: fake.db,
        config: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-test' },
        generate: genAllBad,
      },
    );
    expect(throttled.ok).toBe(false);
    if (!throttled.ok) expect(throttled.code).toBe('rate_limited');
  });
});
