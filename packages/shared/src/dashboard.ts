import { z } from 'zod';
import { Slug, SlugFormat, Uuid } from './common';
import { FieldName } from './datasource';
import { ChartSpec, MAX_CHARTS } from './chart';

export const DashboardStatus = z.enum(['draft', 'published']);
export type DashboardStatus = z.infer<typeof DashboardStatus>;

export const DashboardFilter = z.strictObject({
  id: FieldName,
  label: z.string().trim().min(1).max(80),
  control: z.enum(['select', 'multi_select', 'date_range']),
  targets: z
    .array(z.strictObject({ datasetId: Uuid, field: FieldName }))
    .min(1)
    .max(24),
});
export type DashboardFilter = z.infer<typeof DashboardFilter>;

const DashboardFilters = z
  .array(DashboardFilter)
  .max(8)
  .superRefine((fs, ctx) => {
    const seen = new Set<string>();
    fs.forEach((f, i) => {
      if (seen.has(f.id)) {
        ctx.addIssue({ code: 'custom', path: [i, 'id'], message: 'Duplicate filter id' });
      }
      seen.add(f.id);
    });
  });

export const DashboardName = z.string().trim().min(1).max(120);

export const Dashboard = z.strictObject({
  id: Uuid,
  workspaceId: Uuid,
  name: DashboardName,
  slug: SlugFormat,
  status: DashboardStatus,
  version: z.number().int().min(1),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  filters: DashboardFilters,
  charts: z.array(ChartSpec).max(MAX_CHARTS),
});
export type Dashboard = z.infer<typeof Dashboard>;

export const CreateDashboardRequest = z.strictObject({
  workspaceId: Uuid,
  name: DashboardName,
  slug: Slug.optional(),
});
export type CreateDashboardRequest = z.infer<typeof CreateDashboardRequest>;

export const UpdateDashboardRequest = z.strictObject({
  name: DashboardName.optional(),
  filters: DashboardFilters.optional(),
  version: z.number().int().min(1),
});
export type UpdateDashboardRequest = z.infer<typeof UpdateDashboardRequest>;
