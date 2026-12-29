# Spec: AI Dashboard Creation (Feature 6.1)

- **Phase:** 6 (Growth) — Feature 6.1 (`prompts/phase-6-growth.md`)
- **Status:** Draft — awaiting approval before implementation
- **Product:** Noesis Embed (`apps/web`)
- **Owner:** Architect / Fullstack / Frontend / Security Review

---

## 1. Objective
Enable workspace editors, admins, and owners to describe an analytics dashboard in plain English against a selected dataset and receive a reviewable, 12-column grid dashboard draft (dashboard name, Zod-validated `CreateChartRequest` chart specs, and suggested dashboard filters) powered by the Vercel AI SDK — **with zero raw SQL generation and zero exposure of database credentials or customer rows to the LLM**.

---

## 2. Non-Negotiables & Security Guarantees
1. **Metadata-only prompt context:** The LLM receives ONLY sanitized dataset metadata (`dataset.name`, `dimensions: [{ name, label, type }]`, `measures: [{ name, label, agg, format }]`). Connection strings, passwords, hostnames, SQL table values, and tenant PII never leave `apps/web`.
2. **Double validation (Zod + Query Engine):**
   - Every generated chart is validated against `CreateChartRequest` (strict schema, per-chart-type dimension/measure rules, grid bounds `x + w <= 12`).
   - Every chart's `QuerySpec` is validated against the actual `Dataset` using `@noesis/query-engine`'s `validateQuery(query, dataset)` so unknown fields, invalid time grains, and cross-workspace `datasetId` references are rejected before returning to the UI or saving.
3. **Fail-closed provider configuration:** If neither `OPENAI_API_KEY` nor `ANTHROPIC_API_KEY` is configured, `POST /api/v1/dashboards/generate` fails closed with HTTP `503` (`ai_unconfigured`).
4. **Rate limiting & role gating:** Requires workspace `'editor'` role (matching `createDashboard`), same-origin guard, and `rateLimitHit` caps (`20` requests/hour per user and `60` requests/hour per workspace).
5. **Plan limit preserved:** Saving generated drafts goes through `createDashboard` / `addChart` / `updateDashboard`, preserving existing `checkDashboardLimit` (`plan_limit_exceeded`) and `MAX_CHARTS` (`24`) enforcement cleanly without duplicate DB logic.
6. **Zero schema/migration churn:** Reuses existing `noesis_dashboards`, `noesis_charts`, `noesis_usage_events`, and `noesis_rate_limits`.

---

## 3. Dependencies & Environment Variables
- New packages (`apps/web` only):
  - `ai` (Vercel AI SDK core)
  - `@ai-sdk/openai`
  - `@ai-sdk/anthropic`
- Documented env var names in `.env.example` (names only):
  - `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` (at least one required when AI generation is invoked)
  - `NOESIS_AI_PROVIDER` (optional override: `openai` | `anthropic`; defaults cleanly to whichever key is set, preferring OpenAI when both exist)
  - `NOESIS_AI_MODEL` (optional model override; defaults to `gpt-4o-mini` for OpenAI and `claude-3-5-haiku-latest` for Anthropic)

---

## 4. Contracts (`packages/shared`)
Create `packages/shared/src/ai-dashboard.ts` (exported via `src/index.ts`):
- `GenerateDashboardRequest`:
  - `workspaceId`: `Uuid`
  - `datasetId`: `Uuid`
  - `prompt`: trimmed string (`5..1000` chars)
  - `maxCharts`: int (`1..8`, default `4`)
- `GeneratedChartDraft`: strict subset matching `ChartBody` minus `datasetId` (injected server-side) — `title`, `type`, `dimensions`, `measures`, `sort`, `limit`, `stacked`, `horizontal`, `showLegend` (structured flat for reliable LLM tool/object output, then normalized into canonical `CreateChartRequest` using dataset measure formats and deterministic 12-column auto-layout).
- `GeneratedFilterDraft`: `{ label: string, control: 'select' | 'multi_select' | 'date_range', field: FieldName }`
- `GenerateDashboardResponse`: `{ name, datasetId, charts: CreateChartRequest[], filters: DashboardFilter[], warnings: string[] }`
- Extend `ApiErrorCode` in `packages/shared/src/errors.ts` with `'ai_unconfigured'` and `'ai_generation_failed'`, and classify both under `NotEmbedReachable` in `packages/embed-sdk/src/core/codes.ts`.

---

## 5. Server Pipeline (`apps/web`)
1. **Route:** `POST /api/v1/dashboards/generate` (`apps/web/app/api/v1/dashboards/generate/route.ts`)
   - Pipeline via standard `handle(request, 'POST /api/v1/dashboards/generate', { mutating: true, schema: GenerateDashboardRequest }, ...)`.
   - Error code mappings in `lib/server/embed/result.ts`: `ai_unconfigured` -> `503`, `ai_generation_failed` -> `422`.
2. **Service (`apps/web/lib/server/ai/dashboard-generator.ts`):**
   - Check membership (`requireRole(db, userId, req.workspaceId, 'editor')`).
   - Verify AI provider configured -> else `fail('ai_unconfigured')`.
   - Enforce per-user & per-workspace hourly limits via `rateLimitHit`.
   - Load dataset (`loadDataset(db, req.datasetId, req.workspaceId)`); return `not_found` if absent or cross-workspace.
   - Build system/user prompt containing ONLY dataset name, field names/labels/types/aggs, chart-type shape rules, and Indian formatting convention.
   - Call Vercel AI SDK (`generateText` with `Output.object` or `generateObject` injected via `deps.generate` for deterministic unit testing).
   - Post-process & normalize each generated chart:
     - Derive `viz.valueFormat` from the primary measure's declared `Measure.format`.
     - Pack 12-column grid positions cleanly (`kpi` `3x2` top row, `bar`/`line`/`area`/`pie`/`donut`/`combo` `6x4`, `table` `12x5`) keeping `x + w <= 12`.
     - Parse each normalized object with `CreateChartRequest.safeParse(...)` AND `validateQuery(chart.query, dataset)`.
     - Drop invalid charts with clear entries in `warnings[]`; return `fail('ai_generation_failed')` only if zero valid charts survive.
     - Validate suggested dashboard filters against dataset dimensions.
   - Record anonymized usage event (`ai.dashboard_generated`, metadata `{ datasetId, chartCount, provider }`; never logs raw prompt or rows) via `scheduleAfter`.

---

## 6. Console UI (`apps/web/components/console/`)
- New panel/component `apps/web/components/console/ai-dashboard-drawer.tsx` embedded in [dashboards-list.tsx](file:///d:/Rushil/noesis/apps/web/components/console/dashboards-list.tsx) (editors/admins/owners only):
  - Dataset selector (`datasetsApi.list(workspaceId)`) with empty-state prompt if workspace has 0 datasets.
  - Prompt input + 3 example prompt chips.
  - **"Generate draft"** action calling `POST /api/v1/dashboards/generate` (added to `resources.ts`).
  - Draft review state: editable dashboard title, preview cards showing chart title, type badge, measures/dimensions, and removable toggle per chart, plus any `warnings` note.
  - **"Create dashboard"** action calling existing `dashboardsApi.create`, `dashboardsApi.addChart` (for kept charts), and `dashboardsApi.update` (if filters were generated), then navigating to `/app/[slug]/dashboards/[id]`.
  - Uses `@noesis/ui` semantic tokens only (verified by `pnpm check:no-hex`).

---

## 7. Verification & Exit Gate Plan
1. **Unit & contract tests:**
   - `packages/shared/src/ai-dashboard.test.ts` (Zod validation + invalid prompt/maxCharts bounds).
   - `apps/web/lib/server/ai/dashboard-generator.test.ts` (503 unconfigured, cross-workspace dataset rejected, rate-limit enforced, mocked LLM valid generation -> grid packing + `validateQuery` pass, mocked LLM hallucinated column -> filtered out with warning / `ai_generation_failed`, prompt contains zero credentials).
   - `apps/web/app/api/v1/dashboards/generate/route.test.ts` (origin guard, viewer 403, valid draft response).
   - `apps/web/components/console/ai-dashboard-logic.test.ts` (UI draft filtering & sequential save helper tests).
2. **Gate checks:**
   - `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:scripts`, `pnpm check:no-hex`, `pnpm check:string-sql`, `pnpm check:migrations`, `pnpm test:rls`, `pnpm -F web build`, and `pnpm audit --audit-level=high`.
3. **Handoff:**
   - Write `docs/handoffs/phase-6-ai-dashboards-handoff.md` and update `docs/handoffs/INDEX.md`.

