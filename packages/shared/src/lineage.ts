import { z } from 'zod';

/** Graph schema v1. Mirrors docs/specs/lineage.md §2; Python mirrors the cross-reference checks. */

export const LINEAGE_MAX_NODES = 200_000;
export const LINEAGE_MAX_EDGES = 1_000_000;
export const LINEAGE_MAX_COLUMN_EDGES = 1_000_000;

/** Lower-cased bracket-quoted parts joined by '.', ']' escaped as ']]'. 2-4 parts. */
export const NODE_ID_REGEX = /^(\[([^\]]|\]\])+\]\.){1,3}\[([^\]]|\]\])+\]$/;

export const NodeId = z.string().regex(NODE_ID_REGEX, { message: 'Invalid lineage node id' });
export type NodeId = z.infer<typeof NodeId>;

export const LineageNodeType = z.enum([
  'table',
  'view',
  'procedure',
  'function',
  'external',
  'script',
  'trigger',
]);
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
  'jinja_unrendered',
  'redefined',
  'definition_unavailable',
  'unsupported_language',
  'variable_unresolved',
  'driver_missing',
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

const MODULE_TYPES: ReadonlySet<string> = new Set(['view', 'procedure', 'function', 'trigger']);

/** Columns in one primary or foreign key. */
export const LINEAGE_MAX_KEY_COLUMNS = 64;

/** Foreign keys listed on one edge, so between one pair of tables. Writers drop the rest. */
export const LINEAGE_MAX_FOREIGN_KEYS = 256;

const KeyColumns = z.array(z.string().min(1).max(256)).min(1).max(LINEAGE_MAX_KEY_COLUMNS);

/** One declared foreign key. `refColumns` pairs with `columns` by position; absent when it was not read. */
export const LineageForeignKey = z.strictObject({
  name: z.string().max(256).optional(),
  columns: KeyColumns,
  refColumns: KeyColumns.optional(),
});
export type LineageForeignKey = z.infer<typeof LineageForeignKey>;

export const LineageNodeOrigin = z.enum(['catalog', 'ddl', 'inferred', 'dbt']);
export type LineageNodeOrigin = z.infer<typeof LineageNodeOrigin>;

export const LineageNodeSource = z.strictObject({
  file: z.string().max(1024),
  line: z.number().int().min(1),
});
export type LineageNodeSource = z.infer<typeof LineageNodeSource>;

export const LINEAGE_MAX_PARAMETERS = 2100;

export const LineageParameterMode = z.enum(['in', 'out', 'inout']);
export type LineageParameterMode = z.infer<typeof LineageParameterMode>;

export const LineageParameter = z.strictObject({
  name: z.string().min(1).max(256),
  dataType: z.string().optional(),
  mode: LineageParameterMode,
});
export type LineageParameter = z.infer<typeof LineageParameter>;

export const LineageTriggerTiming = z.enum(['before', 'after', 'instead_of']);
export type LineageTriggerTiming = z.infer<typeof LineageTriggerTiming>;

export const LineageTriggerEvent = z.enum(['insert', 'update', 'delete', 'truncate']);
export type LineageTriggerEvent = z.infer<typeof LineageTriggerEvent>;

export const LineageTrigger = z.strictObject({
  timing: LineageTriggerTiming,
  events: z.array(LineageTriggerEvent).max(4),
  enabled: z.boolean(),
});
export type LineageTrigger = z.infer<typeof LineageTrigger>;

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
    database: z.string().optional(),
    server: z.string().optional(),
    origin: LineageNodeOrigin.optional(),
    source: LineageNodeSource.optional(),
    parameters: z.array(LineageParameter).max(LINEAGE_MAX_PARAMETERS).optional(),
    /** Trigger nodes only. */
    trigger: LineageTrigger.optional(),
    /** Table nodes only, in key order. */
    primaryKey: KeyColumns.optional(),
  })
  .superRefine((node, ctx) => {
    const isModule = MODULE_TYPES.has(node.type);
    if (isModule && node.parseStatus === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['parseStatus'],
        message: 'parseStatus is required for view, procedure, function and trigger nodes',
      });
    }
    if ((node.trigger !== undefined) !== (node.type === 'trigger')) {
      ctx.addIssue({
        code: 'custom',
        path: ['trigger'],
        message: 'trigger is required for trigger nodes and must be absent for others',
      });
    }
    if (node.primaryKey !== undefined && node.type !== 'table') {
      ctx.addIssue({
        code: 'custom',
        path: ['primaryKey'],
        message: 'primaryKey is only allowed on table nodes',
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

/** `fires` runs table or view -> trigger. */
export const LineageEdgeKind = z.enum(['reads', 'writes', 'calls', 'fk', 'references', 'fires']);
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
  /** `fk` edges only: every foreign key between the two tables. */
  foreignKeys: z.array(LineageForeignKey).min(1).max(LINEAGE_MAX_FOREIGN_KEYS).optional(),
});
export type LineageEdge = z.infer<typeof LineageEdge>;

export const ColumnEdgeKind = z.enum(['direct', 'transform', 'aggregate']);
export type ColumnEdgeKind = z.infer<typeof ColumnEdgeKind>;

export const ColumnEndpointRole = z.enum(['column', 'parameter']);
export type ColumnEndpointRole = z.infer<typeof ColumnEndpointRole>;

export const LINEAGE_MAX_VIA = 16;

export const ColumnLineageEdge = z.strictObject({
  fromNode: NodeId,
  fromColumn: z.string().min(1).max(256),
  toNode: NodeId,
  toColumn: z.string().min(1).max(256),
  kind: ColumnEdgeKind,
  expression: z.string().max(500).optional(),
  fromRole: ColumnEndpointRole.optional(),
  toRole: ColumnEndpointRole.optional(),
  /** Ordered `<nodeId>:<@var>` hops. */
  via: z.array(z.string().min(1).max(512)).max(LINEAGE_MAX_VIA).optional(),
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

export const LineageDialect = z.enum(['tsql', 'postgres', 'mysql', 'oracle', 'snowflake', 'ansi']);
export type LineageDialect = z.infer<typeof LineageDialect>;

export const LineageInputKind = z.enum(['catalog', 'files', 'dbt', 'merge', 'hosted']);
export type LineageInputKind = z.infer<typeof LineageInputKind>;

export const LINEAGE_MAX_SOURCES = 64;

export const LineageMetaSource = z.strictObject({
  alias: z.string().min(1).max(120),
  dialect: LineageDialect,
  databaseHash: Sha256Hex,
  toolVersion: z.string(),
  scannedAt: z.iso.datetime({ offset: true }),
  objectCount: z.number().int().min(0),
});
export type LineageMetaSource = z.infer<typeof LineageMetaSource>;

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
    triggers: z.number().int().min(0).optional(),
  }),
  parseSummary: z.strictObject({
    ok: z.number().int().min(0),
    partial: z.number().int().min(0),
    failed: z.number().int().min(0),
  }),
  dialect: LineageDialect.optional(),
  inputKind: LineageInputKind.optional(),
  sources: z.array(LineageMetaSource).max(LINEAGE_MAX_SOURCES).optional(),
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
      if (e.foreignKeys !== undefined && e.kind !== 'fk') {
        ctx.addIssue({
          code: 'custom',
          path: ['edges', i, 'foreignKeys'],
          message: 'foreignKeys is only allowed on fk edges',
        });
      }
      e.foreignKeys?.forEach((fk, j) => {
        if (fk.refColumns !== undefined && fk.refColumns.length !== fk.columns.length) {
          ctx.addIssue({
            code: 'custom',
            path: ['edges', i, 'foreignKeys', j, 'refColumns'],
            message: 'refColumns must have as many columns as columns',
          });
        }
      });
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
