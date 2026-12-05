import { describe, expect, it } from 'vitest';
import { AiDashboardModelOutput, AiProviderName, GenerateDashboardRequest } from './ai-dashboard';

const WS = '11111111-1111-4111-8111-111111111111';
const DS = '22222222-2222-4222-8222-222222222222';

describe('ai-dashboard contracts', () => {
  it('validates prompt length and defaults maxCharts to 4', () => {
    const ok = GenerateDashboardRequest.parse({
      workspaceId: WS,
      datasetId: DS,
      prompt: 'Monthly revenue trend and top regions',
    });
    expect(ok.maxCharts).toBe(4);

    expect(
      GenerateDashboardRequest.safeParse({
        workspaceId: WS,
        datasetId: DS,
        prompt: 'hi',
      }).success,
    ).toBe(false);

    expect(
      GenerateDashboardRequest.safeParse({
        workspaceId: WS,
        datasetId: DS,
        prompt: 'Valid prompt here',
        maxCharts: 12,
      }).success,
    ).toBe(false);
  });

  it('parses structured LLM dashboard output without raw SQL fields', () => {
    const parsed = AiDashboardModelOutput.parse({
      name: 'Executive Sales',
      charts: [
        { title: 'Total revenue', type: 'kpi', dimensions: [], measures: ['revenue'] },
        {
          title: 'Revenue by month',
          type: 'line',
          dimensions: [{ field: 'order_date', grain: 'month' }],
          measures: ['revenue'],
        },
      ],
      filters: [{ label: 'Region', control: 'select', field: 'region' }],
    });
    expect(parsed.charts).toHaveLength(2);
    expect(parsed.filters[0]?.field).toBe('region');

    // Rejects unexpected SQL properties on model output
    expect(
      AiDashboardModelOutput.safeParse({
        name: 'Bad',
        sql: 'SELECT * FROM users',
        charts: [{ title: 'KPI', type: 'kpi', measures: ['revenue'] }],
      }).success,
    ).toBe(false);
  });

  it('accepts free/open-source AI providers alongside optional fallbacks', () => {
    for (const p of ['openrouter', 'ollama', 'openai_compatible', 'openai', 'anthropic']) {
      expect(AiProviderName.parse(p)).toBe(p);
    }
  });
});

