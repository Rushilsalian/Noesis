import {
  COLUMN_NAME_REGEX,
  CreateDatasetRequest,
  DEFAULT_NUMBER_FORMAT,
  FIELD_NAME_REGEX,
  UpdateDatasetRequest,
  type Dataset,
  type DimensionType,
  type MeasureAgg,
  type NumberFormat,
  type TenantColumnType,
} from '@noesis/shared';
import type { TableOption } from './datasource-logic';

export type ColumnRole = 'none' | 'dimension' | 'measure';

export interface ColumnDraft {
  column: string;
  dataType: string;
  /** False when the physical name is not a valid ColumnName (expose it through a view). */
  usable: boolean;
  role: ColumnRole;
  name: string;
  label: string;
  dimType: DimensionType;
  agg: MeasureAgg;
  formatStyle: 'currency' | 'number' | 'percent';
  compact: boolean;
}

export interface DatasetDraft {
  name: string;
  columns: ColumnDraft[];
  /** Adds a `row_count` measure (count of rows). */
  includeRowCount: boolean;
  tenantColumn: string;
  tenantColumnType: TenantColumnType | '';
  embeddable: boolean;
  cacheTtlSeconds: number;
}

const NUMERIC = /(int|numeric|decimal|float|double|real|money|number|serial)/i;
const DATETIME = /(timestamp|datetime|smalldatetime|datetimeoffset)/i;
const DATE = /^date$/i;
const BOOL = /(bool|bit)/i;
const MONEYISH = /(amount|revenue|price|total|cost|sales|inr|value|fee)/i;
const ID_LIKE = /(^id$|_id$|^id_|uuid|guid|key$)/i;

/** Maps a database type name to a dimension type. */
export function dimensionTypeFor(dataType: string): DimensionType {
  const t = dataType.trim();
  if (BOOL.test(t)) return 'boolean';
  if (DATETIME.test(t)) return 'datetime';
  if (DATE.test(t)) return 'date';
  if (NUMERIC.test(t)) return 'number';
  return 'string';
}

export function tenantTypeFor(dataType: string): TenantColumnType {
  const t = dataType.trim().toLowerCase();
  if (t.includes('uuid') || t.includes('uniqueidentifier')) return 'uuid';
  if (/(int|serial)/.test(t) && !t.includes('interval') && !t.includes('point')) return 'integer';
  return 'string';
}

/** Lowercase snake_case FieldName from a physical column; '' if impossible. */
export function fieldNameFor(column: string): string {
  let s = column
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (s !== '' && !/^[a-z]/.test(s)) s = `f_${s}`;
  s = s.slice(0, 63).replace(/_+$/g, '');
  return FIELD_NAME_REGEX.test(s) ? s : '';
}

function uniqueName(base: string, taken: Set<string>): string {
  let n = base;
  let i = 2;
  while (taken.has(n)) {
    const suffix = `_${i++}`;
    n = `${base.slice(0, 63 - suffix.length)}${suffix}`;
  }
  taken.add(n);
  return n;
}

export function labelFor(column: string): string {
  const words = column
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\s]+/g, ' ')
    .trim();
  const out = words.charAt(0).toUpperCase() + words.slice(1);
  return (out || column).slice(0, 80);
}

/** First-pass guesses from the table's columns; the editor refines them. */
export function draftFromTable(table: TableOption): DatasetDraft {
  const taken = new Set<string>(['row_count']);
  const columns = table.columns.map<ColumnDraft>((c) => {
    const dimType = dimensionTypeFor(c.dataType);
    const usable = COLUMN_NAME_REGEX.test(c.name) && fieldNameFor(c.name) !== '';
    const idLike = ID_LIKE.test(c.name);
    const role: ColumnRole = !usable
      ? 'none'
      : dimType === 'number' && !idLike
        ? 'measure'
        : 'dimension';
    return {
      column: c.name,
      dataType: c.dataType,
      usable,
      role,
      name: usable ? uniqueName(fieldNameFor(c.name), taken) : '',
      label: labelFor(c.name),
      dimType,
      agg: 'sum',
      formatStyle: MONEYISH.test(c.name) ? 'currency' : 'number',
      compact: false,
    };
  });
  const tenantGuess = table.columns.find((c) => /^tenant(_id)?$/i.test(c.name));
  return {
    name: labelFor(table.name),
    columns,
    includeRowCount: true,
    tenantColumn: tenantGuess && COLUMN_NAME_REGEX.test(tenantGuess.name) ? tenantGuess.name : '',
    tenantColumnType: tenantGuess ? tenantTypeFor(tenantGuess.dataType) : '',
    embeddable: false,
    cacheTtlSeconds: 600,
  };
}

/** Rebuilds an editable draft from a saved dataset plus the live table columns. */
export function draftFromDataset(ds: Dataset, table: TableOption | undefined): DatasetDraft {
  const base = table ? draftFromTable(table) : null;
  const dimByCol = new Map(ds.dimensions.map((d) => [d.column, d]));
  const meaByCol = new Map(ds.measures.filter((m) => m.column !== null).map((m) => [m.column as string, m]));
  const columns: ColumnDraft[] = (base?.columns ?? []).map((c) => {
    const d = dimByCol.get(c.column);
    const m = meaByCol.get(c.column);
    if (d) return { ...c, role: 'dimension', name: d.name, label: d.label, dimType: d.type };
    if (m) {
      return {
        ...c,
        role: 'measure',
        name: m.name,
        label: m.label,
        agg: m.agg,
        formatStyle: m.format.style,
        compact: m.format.compact,
      };
    }
    return { ...c, role: 'none' };
  });
  // Saved columns missing from the live table stay editable so nothing is silently dropped.
  const known = new Set(columns.map((c) => c.column));
  for (const d of ds.dimensions) {
    if (known.has(d.column)) continue;
    known.add(d.column);
    columns.push({
      column: d.column, dataType: d.type, usable: true, role: 'dimension', name: d.name,
      label: d.label, dimType: d.type, agg: 'sum', formatStyle: 'number', compact: false,
    });
  }
  for (const m of ds.measures) {
    if (m.column === null || known.has(m.column)) continue;
    known.add(m.column);
    columns.push({
      column: m.column, dataType: 'number', usable: true, role: 'measure', name: m.name,
      label: m.label, dimType: 'number', agg: m.agg, formatStyle: m.format.style, compact: m.format.compact,
    });
  }
  const rowCount = ds.measures.find((m) => m.agg === 'count' && m.column === null);
  return {
    name: ds.name,
    columns,
    includeRowCount: rowCount !== undefined,
    tenantColumn: ds.tenantColumn ?? '',
    tenantColumnType: ds.tenantColumnType ?? '',
    embeddable: ds.embeddable,
    cacheTtlSeconds: ds.cacheTtlSeconds,
  };
}

export function numberFormatFor(c: Pick<ColumnDraft, 'formatStyle' | 'compact'>): NumberFormat {
  if (c.formatStyle === 'currency') return { ...DEFAULT_NUMBER_FORMAT, compact: c.compact };
  return {
    style: c.formatStyle,
    notation: 'indian',
    compact: c.compact,
    decimals: c.formatStyle === 'percent' ? 1 : 2,
  };
}

function bodyFields(draft: DatasetDraft) {
  const dimensions = draft.columns
    .filter((c) => c.role === 'dimension')
    .map((c) => ({ name: c.name, label: c.label, column: c.column, type: c.dimType }));
  const measures: {
    name: string;
    label: string;
    agg: MeasureAgg;
    column: string | null;
    format: NumberFormat;
  }[] = draft.columns
    .filter((c) => c.role === 'measure')
    .map((c) => ({
      name: c.name,
      label: c.label,
      agg: c.agg,
      column: c.column,
      format: numberFormatFor(c),
    }));
  if (draft.includeRowCount) {
    measures.push({
      name: 'row_count',
      label: 'Row count',
      agg: 'count',
      column: null,
      format: { style: 'number', notation: 'indian', compact: false, decimals: 0 },
    });
  }
  const tenant = draft.tenantColumn !== '' && draft.tenantColumnType !== '';
  return {
    name: draft.name,
    dimensions,
    measures,
    tenantColumn: tenant ? draft.tenantColumn : null,
    tenantColumnType: tenant ? draft.tenantColumnType || null : null,
    embeddable: draft.embeddable,
    cacheTtlSeconds: draft.cacheTtlSeconds,
  };
}

export interface DraftIssue {
  path: string;
  message: string;
}

function issuesFrom(error: { issues: { path: PropertyKey[]; message: string }[] }): DraftIssue[] {
  return error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
}

export function buildCreateDatasetRequest(
  workspaceId: string,
  datasourceId: string,
  table: { schema: string; name: string },
  draft: DatasetDraft,
): { ok: true; value: CreateDatasetRequest } | { ok: false; issues: DraftIssue[] } {
  const parsed = CreateDatasetRequest.safeParse({
    workspaceId,
    datasourceId,
    source: { schema: table.schema, table: table.name },
    ...bodyFields(draft),
  });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, issues: issuesFrom(parsed.error) };
}

export function buildUpdateDatasetRequest(
  version: number,
  draft: DatasetDraft,
): { ok: true; value: UpdateDatasetRequest } | { ok: false; issues: DraftIssue[] } {
  const parsed = UpdateDatasetRequest.safeParse({ version, ...bodyFields(draft) });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, issues: issuesFrom(parsed.error) };
}
