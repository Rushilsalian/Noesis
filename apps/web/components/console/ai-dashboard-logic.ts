import type { CreateChartRequest, DashboardFilter } from '@noesis/shared';
import type { ApiResult, ClientError } from './api';

export interface SaveAiDashboardDeps {
  create: (body: { workspaceId: string; name: string }) => Promise<ApiResult<{ id: string }>>;
  addChart: (dashboardId: string, chart: CreateChartRequest) => Promise<ApiResult<number | undefined>>;
  update: (
    dashboardId: string,
    body: { filters: DashboardFilter[]; version: number },
  ) => Promise<ApiResult<undefined>>;
}

export type SaveAiDashboardOutcome =
  | { ok: true; dashboardId: string; warning?: string }
  | { ok: false; error: ClientError };

/** Filters generated charts by excluded card indices while preserving order. */
export function selectDraftCharts(
  charts: readonly CreateChartRequest[],
  excludedIndices: ReadonlySet<number>,
): CreateChartRequest[] {
  return charts.filter((_, i) => !excludedIndices.has(i));
}

/** Creates the draft dashboard, attaches kept charts sequentially, and applies suggested filters. */
export async function saveGeneratedDashboard(
  deps: SaveAiDashboardDeps,
  args: {
    workspaceId: string;
    name: string;
    charts: readonly CreateChartRequest[];
    filters: readonly DashboardFilter[];
  },
): Promise<SaveAiDashboardOutcome> {
  const created = await deps.create({ workspaceId: args.workspaceId, name: args.name.trim() || 'AI Dashboard' });
  if (!created.ok) return created;

  const dashboardId = created.data.id;
  let version = 1;
  let failedCharts = 0;

  for (const chart of args.charts) {
    const added = await deps.addChart(dashboardId, chart);
    if (!added.ok) {
      failedCharts += 1;
      continue;
    }
    version = added.data ?? version + 1;
  }

  if (args.filters.length > 0) {
    await deps.update(dashboardId, { filters: [...args.filters], version });
  }

  if (failedCharts > 0) {
    return {
      ok: true,
      dashboardId,
      warning: `Dashboard created, though ${failedCharts} chart(s) could not be saved automatically.`,
    };
  }
  return { ok: true, dashboardId };
}

