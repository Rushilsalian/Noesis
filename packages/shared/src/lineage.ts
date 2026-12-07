import { z } from 'zod';

/** Graph schema v1. Mirrors docs/specs/lineage.md §2; Python mirrors the cross-reference checks. */

export const LINEAGE_MAX_NODES = 50_000;
export const LINEAGE_MAX_EDGES = 200_000;
export const LINEAGE_MAX_COLUMN_EDGES = 500_000;

/** Lower-cased bracket-quoted parts joined by '.', ']' escaped as ']]'. 2-4 parts. */
export const NODE_ID_REGEX = /^(\[([^\]]|\]\])+\]\.){1,3}\[([^\]]|\]\])+\]$/;

export const NodeId = z.string().regex(NODE_ID_REGEX, { message: 'Invalid lineage node id' });
export type NodeId = z.infer<typeof NodeId>;

export const LineageNodeType = z.enum(['table', 'view', 'procedure', 'function', 'external']);
export type LineageNodeType = z.infer<typeof LineageNodeType>;

export const ParseStatus = z.enum(['ok', 'partial', 'failed']);
export type ParseStatus = z.infer<typeof ParseStatus>;

export const ParseIssueCode = z.enum([
  'dynamic_sql',
  'parse_error',
  'unsupported_statement',
  'encrypted',
  'unresolved_reference',
  'dependency_fallback',
  'temp_table_unresolved',
  'truncated',
]);
export type ParseIssueCode = z.infer<typeof ParseIssueCode>;

export const ParseIssue = z.strictObject({
  code: ParseIssueCode,
  message: z.string().max(500),
  line: z.number().int().min(1).optional(),
});
export type ParseIssue = z.infer<typeof ParseIssue>;

export const LineageColumn = z.strictObject({
  name: z.string(),
  dataType: z.string(),
  nullable: z.boolean(),
});
export type LineageColumn = z.infer<typeof LineageColumn>;

const MODULE_TYPES: ReadonlySet<string> = new Set(['view', 'procedure', 'function']);

export const LineageNode = z
  .strictObject({
    id: NodeId,
    type: LineageNodeType,
    schema: z.string(),
    name: z.string(),
    columns: z.array(LineageColumn).optional(),
    rowCount: z.number().int().min(0).optional(),
    parseStatus: ParseStatus.optional(),
    parseIssues: z.array(ParseIssue).optional(),
    sql: z.string().optional(),
  })
  .superRefine((node, ctx) => {
    const isModule = MODULE_TYPES.has(node.type);
    if (isModule && node.parseStatus === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['parseStatus'],
        message: 'parseStatus is required for view, procedure and function nodes',
      });
    }
    if (!isModule && node.parseStatus !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['parseStatus'],
        message: 'parseStatus must be absent for table and external nodes',
      });
    }
  });
export type LineageNode = z.infer<typeof LineageNode>;

export const LineageEdgeKind = z.enum(['reads', 'writes', 'calls', 'fk', 'references']);
export type LineageEdgeKind = z.infer<typeof LineageEdgeKind>;

export const LineageEdgeSource = z.enum(['parsed', 'dependency', 'catalog']);
export type LineageEdgeSource = z.infer<typeof LineageEdgeSource>;

export const LineageEdge = z.strictObject({
  /** Must equal `${kind}:${from}->${to}`. */
  id: z.string(),
  from: NodeId,
  to: NodeId,
  kind: LineageEdgeKind,
  columns: z.array(z.string()).optional(),
  source: LineageEdgeSource,
});
export type LineageEdge = z.infer<typeof LineageEdge>;

export const ColumnEdgeKind = z.enum(['direct', 'transform', 'aggregate']);
export type ColumnEdgeKind = z.infer<typeof ColumnEdgeKind>;

export const ColumnLineageEdge = z.strictObject({
  fromNode: NodeId,
  fromColumn: z.string().min(1).max(256),
  toNode: NodeId,
  toColumn: z.string().min(1).max(256),
  kind: ColumnEdgeKind,
  expression: z.string().max(500).optional(),
});
export type ColumnLineageEdge = z.infer<typeof ColumnLineageEdge>;

export const LineageRuleKind = z.enum(['filter', 'join', 'aggregation']);
export type LineageRuleKind = z.infer<typeof LineageRuleKind>;

export const LineageRule = z.strictObject({
  nodeId: NodeId,
  kind: LineageRuleKind,
  sql: z.string().max(2000),
  tables: z.array(NodeId),
  columns: z.array(z.string()),
  statementIndex: z.number().int().min(0),
});
export type LineageRule = z.infer<typeof LineageRule>;

const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, { message: 'Expected lower-case sha256 hex' });

export const LineageMeta = z.strictObject({
  toolVersion: z.string(),
  scannedAt: z.iso.datetime({ offset: true }),
  serverVersionHash: Sha256Hex,
  databaseHash: Sha256Hex,
  serverName: z.string().optional(),
  databaseName: z.string().optional(),
  objectCounts: z.strictObject({
    tables: z.number().int().min(0),
    views: z.number().int().min(0),
    procedures: z.number().int().min(0),
    functions: z.number().int().min(0),
  }),
  parseSummary: z.strictObject({
    ok: z.number().int().min(0),
    partial: z.number().int().min(0),
    failed: z.number().int().min(0),
  }),
});
export type LineageMeta = z.infer<typeof LineageMeta>;

export const LineageGraph = z
  .strictObject({
    schemaVersion: z.literal(1),
    meta: LineageMeta,
    nodes: z.array(LineageNode).max(LINEAGE_MAX_NODES),
    edges: z.array(LineageEdge).max(LINEAGE_MAX_EDGES),
    columnEdges: z.array(ColumnLineageEdge).max(LINEAGE_MAX_COLUMN_EDGES).optional(),
    rules: z.array(LineageRule),
  })
  .superRefine((graph, ctx) => {
    const nodeIds = new Set<string>();
    graph.nodes.forEach((n, i) => {
      if (nodeIds.has(n.id)) {
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: 'Duplicate node id' });
      }
      nodeIds.add(n.id);
    });

    const edgeIds = new Set<string>();
    graph.edges.forEach((e, i) => {
      if (edgeIds.has(e.id)) {
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'id'], message: 'Duplicate edge id' });
      }
      edgeIds.add(e.id);
      if (e.id !== `${e.kind}:${e.from}->${e.to}`) {
        ctx.addIssue({
          code: 'custom',
          path: ['edges', i, 'id'],
          message: 'Edge id must be <kind>:<from>-><to>',
        });
      }
      if (!nodeIds.has(e.from)) {
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'from'], message: 'Unknown node id' });
      }
      if (!nodeIds.has(e.to)) {
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'to'], message: 'Unknown node id' });
      }
    });

    graph.rules.forEach((r, i) => {
      if (!nodeIds.has(r.nodeId)) {
        ctx.addIssue({ code: 'custom', path: ['rules', i, 'nodeId'], message: 'Unknown node id' });
      }
      r.tables.forEach((t, j) => {
        if (!nodeIds.has(t)) {
          ctx.addIssue({ code: 'custom', path: ['rules', i, 'tables', j], message: 'Unknown node id' });
        }
      });
    });

    graph.columnEdges?.forEach((ce, i) => {
      if (!nodeIds.has(ce.fromNode)) {
        ctx.addIssue({ code: 'custom', path: ['columnEdges', i, 'fromNode'], message: 'Unknown node id' });
      }
      if (!nodeIds.has(ce.toNode)) {
        ctx.addIssue({ code: 'custom', path: ['columnEdges', i, 'toNode'], message: 'Unknown node id' });
      }
    });
  });
export type LineageGraph = z.infer<typeof LineageGraph>;
