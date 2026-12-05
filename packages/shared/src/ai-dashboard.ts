import { z } from 'zod';
import { ChartType, CreateChartRequest } from './chart';
import { Uuid } from './common';
import { DashboardFilter, DashboardName } from './dashboard';
import { FieldName } from './datasource';
import { Grain } from './query';

export const AiProviderName = z.enum(['openrouter', 'ollama', 'openai_compatible', 'openai', 'anthropic']);
export type AiProviderName = z.infer<typeof AiProviderName>;

export const GenerateDashboardRequest = z.strictObject({
  workspaceId: Uuid,
  datasetId: Uuid,
  prompt: z.string().trim().min(5, 'Describe what the dashboard should show').max(1000),
  maxCharts: z.number().int().min(1).max(8).default(4),
});
export type GenerateDashboardRequest = z.infer<typeof GenerateDashboardRequest>;

/** Flat LLM-friendly chart draft normalized server-side into CreateChartRequest. */
export const GeneratedChartDraft = z.strictObject({
  title: z.string().trim().min(1).max(120),
  type: ChartType,
  dimensions: z
    .array(
      z.strictObject({
        field: FieldName,
        grain: Grain.optional(),
      }),
    )
    .max(3)
    .default([]),
  measures: z.array(FieldName).max(6).default([]),
  sort: z
    .array(
      z.strictObject({
        field: FieldName,
        dir: z.enum(['asc', 'desc']),
      }),
    )
    .max(3)
    .default([]),
  limit: z.number().int().min(1).max(500).default(50),
  stacked: z.boolean().default(false),
  horizontal: z.boolean().default(false),
  showLegend: z.boolean().default(true),
});
export type GeneratedChartDraft = z.infer<typeof GeneratedChartDraft>;

export const GeneratedFilterDraft = z.strictObject({
  label: z.string().trim().min(1).max(80),
  control: z.enum(['select', 'multi_select', 'date_range']),
  field: FieldName,
});
export type GeneratedFilterDraft = z.infer<typeof GeneratedFilterDraft>;

/** Structured schema requested from Vercel AI SDK model output. */
export const AiDashboardModelOutput = z.strictObject({
  name: DashboardName,
  charts: z.array(GeneratedChartDraft).min(1).max(8),
  filters: z.array(GeneratedFilterDraft).max(6).default([]),
});
export type AiDashboardModelOutput = z.infer<typeof AiDashboardModelOutput>;

export const GenerateDashboardResponse = z.strictObject({
  name: DashboardName,
  datasetId: Uuid,
  charts: z.array(CreateChartRequest).min(1).max(8),
  filters: z.array(DashboardFilter).max(8),
  warnings: z.array(z.string()),
  provider: AiProviderName,
  model: z.string(),
});
export type GenerateDashboardResponse = z.infer<typeof GenerateDashboardResponse>;

