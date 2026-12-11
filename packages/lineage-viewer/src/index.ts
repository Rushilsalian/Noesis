export { LineageViewer, type LineageViewerProps } from './lineage-viewer';
export {
  listImpactColumns,
  traceColumnImpact,
  type ColumnImpactDirection,
  type ColumnImpactHop,
  type ColumnImpactResult,
} from './impact';
export { markLineageOpen } from './perf';
export { parseGraphFile } from './parse-file';
export type { ParseResult } from './worker/clients';
export type { ParseStage } from './worker/protocol';
export { parseLineageGraph, SUPPORTED_SCHEMA_VERSION, type ParseOutcome } from './parse';
export {
  AnalysisInputError,
  DIFF_NODE_STATUSES,
  FAIL_ON_MODES,
  UNUSED_CATEGORIES,
  UNUSED_NOTICE,
  buildDiffUnion,
  changedFields,
  compileGlob,
  dialectWarning,
  diffGraphs,
  failOnExitCode,
  findUnused,
  matchedConditions,
  mergeGraphs,
  parseAlias,
  parseIgnoreText,
  toJson,
  unusedToCsv,
  type DiffNodeStatus,
  type DiffUnion,
  type FailOnMode,
  type MergeInput,
  type UnusedOptions,
} from './analysis';
export { DIFF_STYLE } from './components/nodes';
export { downloadText } from './download';
