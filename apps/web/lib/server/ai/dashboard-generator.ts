import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { generateObject } from 'ai';
import { validateQuery } from '@noesis/query-engine';
import {
  AiDashboardModelOutput,
  CreateChartRequest,
  DEFAULT_NUMBER_FORMAT,
  DashboardFilter,
  type AiProviderName,
  type ChartPosition,
  type Dataset,
  type GenerateDashboardRequest,
  type GenerateDashboardResponse,
  type GeneratedChartDraft,
} from '@noesis/shared';
import { createServiceSupabase } from '@noesis/db/service';
import type { Db } from '../db';
import { scheduleAfter } from '../embed/engine';
import { DATASET_COLUMNS, rowToDataset } from '../embed/mappers';
import { fail, ok, rateLimited, requireRole, type EResult } from '../embed/result';
import { logEvent } from '../http';
import { rateLimitHit } from '../rate-limit';

export const AI_USER_HOURLY_LIMIT = 20;
export const AI_WORKSPACE_HOURLY_LIMIT = 60;
const AI_WINDOW_S = 3600;

export interface AiRuntimeConfig {
  provider: AiProviderName;
  model: string;
  apiKey: string;
  baseURL?: string;
}

export interface GenerateAiDeps {
  db?: Db;
  config?: AiRuntimeConfig | null;
  generate?: (args: {
    config: AiRuntimeConfig;
    system: string;
    prompt: string;
  }) => Promise<AiDashboardModelOutput>;
  requestId?: string;
}

const DEFAULT_MODELS: Readonly<Record<AiProviderName, string>> = {
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
  ollama: 'llama3.2',
  openai_compatible: 'llama-3.3-70b-instruct',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
};

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

function normalizeOllamaBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
}

/** Resolves configured LLM provider/model from env; returns null so callers fail closed. */
export function resolveAiConfig(env: Record<string, string | undefined> = process.env): AiRuntimeConfig | null {
  const openrouterKey = env.OPENROUTER_API_KEY?.trim() || '';
  const ollamaUrl = env.OLLAMA_BASE_URL?.trim() || '';
  const aiBaseUrl = env.AI_BASE_URL?.trim().replace(/\/+$/, '') || '';
  const genericKey = env.AI_API_KEY?.trim() || '';
  const openaiKey = env.OPENAI_API_KEY?.trim() || '';
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim() || '';
  const requested = env.NOESIS_AI_PROVIDER?.trim().toLowerCase();

  let provider: AiProviderName | null = null;
  if (requested === 'openrouter' && (openrouterKey || genericKey)) provider = 'openrouter';
  else if (requested === 'ollama') provider = 'ollama';
  else if (requested === 'openai_compatible' && aiBaseUrl) provider = 'openai_compatible';
  else if (requested === 'anthropic' && anthropicKey) provider = 'anthropic';
  else if (requested === 'openai' && openaiKey) provider = 'openai';
  else if (!requested) {
    if (openrouterKey) provider = 'openrouter';
    else if (ollamaUrl) provider = 'ollama';
    else if (aiBaseUrl) provider = 'openai_compatible';
    else if (openaiKey) provider = 'openai';
    else if (anthropicKey) provider = 'anthropic';
  }

  if (!provider) return null;
  const model = env.NOESIS_AI_MODEL?.trim() || DEFAULT_MODELS[provider];

  if (provider === 'openrouter') {
    return {
      provider,
      model,
      apiKey: openrouterKey || genericKey,
      baseURL: OPENROUTER_BASE_URL,
    };
  }
  if (provider === 'ollama') {
    return {
      provider,
      model,
      apiKey: genericKey || 'ollama',
      baseURL: normalizeOllamaBaseUrl(ollamaUrl || aiBaseUrl || 'http://127.0.0.1:11434'),
    };
  }
  if (provider === 'openai_compatible') {
    return {
      provider,
      model,
      apiKey: genericKey || openaiKey || 'local',
      baseURL: aiBaseUrl,
    };
  }

  const apiKey = provider === 'openai' ? openaiKey : anthropicKey;
  return { provider, model, apiKey };
}

/** Strict metadata-only prompt (no credentials, hostnames, SQL values, or row samples). */
export function buildAiDashboardPrompt(
  dataset: Dataset,
  req: GenerateDashboardRequest,
): { system: string; prompt: string } {
  const dimensions = dataset.dimensions.map((d) => ({
    name: d.name,
    label: d.label,
    type: d.type,
  }));
  const measures = dataset.measures.map((m) => ({
    name: m.name,
    label: m.label,
    agg: m.agg,
  }));

  const system = [
    'You are an analytics designer for Embed by Noesis.',
    'Generate a structured dashboard specification strictly using ONLY the dimension and measure field names listed below.',
    'Never output raw SQL or invent field names not in the schema.',
    'Chart constraints:',
    '- kpi: 0 dimensions, exactly 1 measure',
    '- pie / donut: exactly 1 dimension, exactly 1 measure',
    '- bar / line / area: 1-2 dimensions, at least 1 measure (use grain="month"|"week"|"day"|"quarter"|"year" on date/datetime dimensions when trends are requested)',
    '- combo: exactly 1 dimension, at least 2 measures',
    '- table: any valid dimensions/measures from the dataset',
    `Generate between 1 and ${req.maxCharts} charts plus up to 3 useful filters using dimension field names.`,
  ].join('\n');

  const prompt = JSON.stringify({
    request: req.prompt,
    maxCharts: req.maxCharts,
    dataset: {
      name: dataset.name,
      dimensions,
      measures,
    },
  });

  return { system, prompt };
}

function packChartPosition(
  type: GeneratedChartDraft['type'],
  cursor: { x: number; y: number; rowMaxH: number },
): ChartPosition {
  const dims =
    type === 'kpi'
      ? { w: 3, h: 2 }
      : type === 'table'
        ? { w: 12, h: 5 }
        : { w: 6, h: 4 };

  if (cursor.x + dims.w > 12) {
    cursor.y += cursor.rowMaxH;
    cursor.x = 0;
    cursor.rowMaxH = 0;
  }

  const pos: ChartPosition = { x: cursor.x, y: cursor.y, w: dims.w, h: dims.h };
  cursor.x += dims.w;
  cursor.rowMaxH = Math.max(cursor.rowMaxH, dims.h);
  if (cursor.x >= 12) {
    cursor.y += cursor.rowMaxH;
    cursor.x = 0;
    cursor.rowMaxH = 0;
  }
  return pos;
}

/** Normalizes, packs layout, and double-validates LLM output against Zod + Query Engine. */
export function normalizeAiDashboardDraft(
  raw: AiDashboardModelOutput,
  dataset: Dataset,
  maxCharts: number,
  meta: { provider: AiProviderName; model: string },
): { ok: true; value: GenerateDashboardResponse } | { ok: false; message: string } {
  const measureMap = new Map(dataset.measures.map((m) => [m.name, m]));
  const dimMap = new Map(dataset.dimensions.map((d) => [d.name, d]));
  const warnings: string[] = [];
  const charts: CreateChartRequest[] = [];
  const cursor = { x: 0, y: 0, rowMaxH: 0 };

  for (const draft of raw.charts.slice(0, maxCharts)) {
    const primaryMeasure = draft.measures.length > 0 ? measureMap.get(draft.measures[0]!) : undefined;
    const valueFormat = primaryMeasure?.format ?? DEFAULT_NUMBER_FORMAT;
    const position = packChartPosition(draft.type, { ...cursor });

    const comboSeries =
      draft.type === 'combo'
        ? draft.measures.slice(0, 6).map((measure, idx) => ({
            measure,
            as: idx === 0 ? ('bar' as const) : ('line' as const),
            axis: idx === 0 ? ('left' as const) : ('right' as const),
          }))
        : undefined;

    const candidate: unknown = {
      datasetId: dataset.id,
      title: draft.title,
      type: draft.type,
      query: {
        datasetId: dataset.id,
        dimensions: draft.dimensions,
        measures: draft.measures,
        filters: [],
        sort: draft.sort,
        limit: draft.limit,
      },
      viz: {
        stacked: draft.stacked,
        horizontal: draft.horizontal,
        showLegend: draft.showLegend,
        valueFormat,
        ...(comboSeries ? { series: comboSeries } : {}),
      },
      position,
    };

    const parsed = CreateChartRequest.safeParse(candidate);
    if (!parsed.success) {
      warnings.push(`Skipped "${draft.title}": ${parsed.error.issues[0]?.message ?? 'invalid chart shape'}.`);
      continue;
    }

    try {
      validateQuery(parsed.data.query, dataset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'invalid dataset field';
      warnings.push(`Skipped "${draft.title}": ${msg}.`);
      continue;
    }

    // Commit grid position only once chart survives validation.
    const committedPos = packChartPosition(parsed.data.type, cursor);
    charts.push({ ...parsed.data, position: committedPos });
  }

  if (charts.length === 0) {
    return {
      ok: false,
      message: warnings[0] ?? 'None of the generated charts matched the selected dataset schema.',
    };
  }

  const filters: DashboardFilter[] = [];
  const usedFilterIds = new Set<string>();
  for (const f of raw.filters) {
    const dim = dimMap.get(f.field);
    if (!dim) continue;
    if (f.control === 'date_range' && dim.type !== 'date' && dim.type !== 'datetime') continue;
    const id = `f_${dim.name}`.slice(0, 64);
    if (usedFilterIds.has(id)) continue;
    const candidateFilter = DashboardFilter.safeParse({
      id,
      label: f.label,
      control: f.control,
      targets: [{ datasetId: dataset.id, field: dim.name }],
    });
    if (candidateFilter.success) {
      usedFilterIds.add(id);
      filters.push(candidateFilter.data);
    }
  }

  return {
    ok: true,
    value: {
      name: raw.name,
      datasetId: dataset.id,
      charts,
      filters,
      warnings,
      provider: meta.provider,
      model: meta.model,
    },
  };
}

async function runDefaultAiGenerate(args: {
  config: AiRuntimeConfig;
  system: string;
  prompt: string;
}): Promise<AiDashboardModelOutput> {
  let model;
  if (args.config.provider === 'anthropic') {
    model = createAnthropic({ apiKey: args.config.apiKey })(args.config.model);
  } else if (args.config.provider === 'openai') {
    model = createOpenAI({ apiKey: args.config.apiKey })(args.config.model);
  } else {
    const compat = createOpenAI({
      apiKey: args.config.apiKey,
      ...(args.config.baseURL ? { baseURL: args.config.baseURL } : {}),
      ...(args.config.provider === 'openrouter'
        ? { headers: { 'HTTP-Referer': 'https://noesis.local', 'X-Title': 'Embed by Noesis' } }
        : {}),
    });
    model = compat.chat(args.config.model);
  }

  const res = await generateObject({
    model,
    schema: AiDashboardModelOutput,
    system: args.system,
    prompt: args.prompt,
    temperature: 0.2,
    maxOutputTokens: 2048,
  });
  return res.object;
}

/** Generates a Zod + QueryEngine verified dashboard draft from plain-English user prompt. */
export async function generateDashboardDraft(
  userId: string,
  req: GenerateDashboardRequest,
  deps?: GenerateAiDeps,
): Promise<EResult<GenerateDashboardResponse>> {
  const db = deps?.db ?? (createServiceSupabase() as unknown as Db);
  const access = await requireRole(db, userId, req.workspaceId, 'editor');
  if (!access.ok) return access.result;

  const config = deps?.config !== undefined ? deps.config : resolveAiConfig();
  if (!config) return fail('ai_unconfigured');

  const verdict = await rateLimitHit(
    [
      { bucket: 'ai_dash.user', id: userId, limit: AI_USER_HOURLY_LIMIT },
      { bucket: 'ai_dash.ws', id: req.workspaceId, limit: AI_WORKSPACE_HOURLY_LIMIT },
    ],
    AI_WINDOW_S,
  );
  if (verdict.state !== 'ok') return rateLimited(verdict.retryAfterS);

  const { data: dsRow, error: dsErr } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('id', req.datasetId)
    .eq('workspace_id', req.workspaceId)
    .maybeSingle();

  if (dsErr) return fail('internal');
  const dataset = dsRow ? rowToDataset(dsRow) : null;
  if (!dataset) return fail('not_found');

  const { system, prompt } = buildAiDashboardPrompt(dataset, req);

  let rawOutput: AiDashboardModelOutput;
  try {
    const gen = deps?.generate ?? runDefaultAiGenerate;
    rawOutput = await gen({ config, system, prompt });
  } catch {
    logEvent({
      requestId: deps?.requestId ?? 'ai',
      route: 'POST /api/v1/dashboards/generate',
      userId,
      event: 'ai_provider_failed',
    });
    return fail('ai_generation_failed');
  }

  const normalized = normalizeAiDashboardDraft(rawOutput, dataset, req.maxCharts, {
    provider: config.provider,
    model: config.model,
  });
  if (!normalized.ok) {
    return fail('ai_generation_failed', [{ path: 'prompt', message: normalized.message }]);
  }

  scheduleAfter(async () => {
    await db.from('noesis_usage_events').insert({
      workspace_id: req.workspaceId,
      event_type: 'ai.dashboard_generated',
      quantity: 1,
      metadata: {
        datasetId: dataset.id,
        chartCount: normalized.value.charts.length,
        provider: config.provider,
      },
    });
  });

  return ok(normalized.value);
}
