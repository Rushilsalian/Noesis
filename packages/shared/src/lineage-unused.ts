import { z } from 'zod';
import { NodeId } from './lineage';

/** `noesis-lineage unused` output. Mirrors docs/specs/lineage-platform.md §3. */

export const LineageUnusedCategory = z.enum([
  'table_unread',
  'table_write_only',
  'view_unread',
  'procedure_uncalled',
  'function_uncalled',
  'broken_reference',
]);
export type LineageUnusedCategory = z.infer<typeof LineageUnusedCategory>;

export const LineageUnusedConfidence = z.enum(['high', 'low']);
export type LineageUnusedConfidence = z.infer<typeof LineageUnusedConfidence>;

export const LineageUnusedItem = z.strictObject({
  id: NodeId,
  category: LineageUnusedCategory,
  /** For broken_reference: the node id that is referenced but missing. */
  missing: NodeId.optional(),
  confidence: LineageUnusedConfidence,
  reason: z.string().max(500),
});
export type LineageUnusedItem = z.infer<typeof LineageUnusedItem>;

const Count = z.number().int().min(0);

export const LineageUnusedReport = z.strictObject({
  reportVersion: z.literal(1),
  items: z.array(LineageUnusedItem),
  summary: z.strictObject({
    total: Count,
    byCategory: z.strictObject({
      table_unread: Count,
      table_write_only: Count,
      view_unread: Count,
      procedure_uncalled: Count,
      function_uncalled: Count,
      broken_reference: Count,
    }),
    high: Count,
    low: Count,
  }),
});
export type LineageUnusedReport = z.infer<typeof LineageUnusedReport>;
