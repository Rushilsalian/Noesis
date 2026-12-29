import { z } from 'zod';
import { NodeId } from './lineage';

/** `noesis-lineage diff` output. Mirrors docs/specs/lineage-platform.md §3. Arrays are sorted for byte-stable output. */

export const LINEAGE_DIFF_MAX_DEPENDENTS = 50;

const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, { message: 'Expected lower-case sha256 hex' });
const Count = z.number().int().min(0);

export const LineageDiffSide = z.strictObject({
  databaseHash: Sha256Hex,
  scannedAt: z.iso.datetime({ offset: true }),
  toolVersion: z.string(),
});
export type LineageDiffSide = z.infer<typeof LineageDiffSide>;

export const LineageDiffNodeField = z.enum(['type', 'parseStatus', 'columns', 'sql', 'parameters', 'trigger', 'primaryKey']);
export type LineageDiffNodeField = z.infer<typeof LineageDiffNodeField>;

export const LineageDiffChangedNode = z.strictObject({
  id: NodeId,
  fields: z.array(LineageDiffNodeField).min(1),
});
export type LineageDiffChangedNode = z.infer<typeof LineageDiffChangedNode>;

export const LineageDiffChangedEdge = z.strictObject({
  id: z.string(),
  fields: z.array(z.string()).min(1),
});
export type LineageDiffChangedEdge = z.infer<typeof LineageDiffChangedEdge>;

export const LineageDiffColumnEdgeKey = z.strictObject({
  fromNode: NodeId,
  fromColumn: z.string().min(1).max(256),
  toNode: NodeId,
  toColumn: z.string().min(1).max(256),
});
export type LineageDiffColumnEdgeKey = z.infer<typeof LineageDiffColumnEdgeKey>;

export const LineageDiffRuleKey = z.strictObject({
  nodeId: NodeId,
  kind: z.enum(['filter', 'join', 'aggregation']),
  /** First 16 hex chars of sha256(sql). */
  sqlHash: z.string().regex(/^[0-9a-f]{16}$/),
});
export type LineageDiffRuleKey = z.infer<typeof LineageDiffRuleKey>;

export const LineageDiffFindingCode = z.enum([
  'removed_with_dependents',
  'new_parse_failure',
  'new_unresolved_reference',
]);
export type LineageDiffFindingCode = z.infer<typeof LineageDiffFindingCode>;

export const LineageDiffFinding = z.strictObject({
  code: LineageDiffFindingCode,
  id: NodeId,
  /** Set when the finding is about one removed column of `id`. */
  column: z.string().min(1).max(256).optional(),
  dependents: z.array(NodeId).max(LINEAGE_DIFF_MAX_DEPENDENTS),
});
export type LineageDiffFinding = z.infer<typeof LineageDiffFinding>;

export const LineageDiff = z.strictObject({
  diffVersion: z.literal(1),
  a: LineageDiffSide,
  b: LineageDiffSide,
  summary: z.strictObject({
    nodesAdded: Count,
    nodesRemoved: Count,
    nodesChanged: Count,
    edgesAdded: Count,
    edgesRemoved: Count,
    edgesChanged: Count,
    columnEdgesAdded: Count,
    columnEdgesRemoved: Count,
    rulesAdded: Count,
    rulesRemoved: Count,
    findings: Count,
  }),
  nodes: z.strictObject({
    added: z.array(NodeId),
    removed: z.array(NodeId),
    changed: z.array(LineageDiffChangedNode),
  }),
  edges: z.strictObject({
    added: z.array(z.string()),
    removed: z.array(z.string()),
    changed: z.array(LineageDiffChangedEdge),
  }),
  columnEdges: z.strictObject({
    added: z.array(LineageDiffColumnEdgeKey),
    removed: z.array(LineageDiffColumnEdgeKey),
  }),
  rules: z.strictObject({
    added: z.array(LineageDiffRuleKey),
    removed: z.array(LineageDiffRuleKey),
  }),
  findings: z.array(LineageDiffFinding),
});
export type LineageDiff = z.infer<typeof LineageDiff>;
