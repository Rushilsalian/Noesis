'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { CellValue, QueryResult, ResultColumn } from '@noesis/shared';
import { formatCategory, shapeOf, type Grain } from './data';
import { EMPTY_VALUE, formatNumber } from './format';
import type { ChartSpecInput } from './options';
import type { ChartTheme } from './theme';

export interface KpiParts {
  label: string;
  /** Formatted value, or an em dash when the measure is null. */
  value: string;
}

/** Pure: first measure of the first row. */
export function kpiParts(spec: ChartSpecInput, result: QueryResult): KpiParts | null {
  const measure = shapeOf(result).measures[0];
  const row = result.rows[0];
  if (!measure || !row) return null;
  return { label: measure.column.label, value: formatNumber(row[measure.index] as number | string | null, spec.viz.valueFormat) };
}

export interface TableCell {
  text: string;
  numeric: boolean;
}

/** Pure: display text per cell; measures use `viz.valueFormat`, dates are trimmed to grain. */
export function tableCell(
  cell: CellValue | undefined,
  column: ResultColumn,
  spec: ChartSpecInput,
  grain?: Grain,
): TableCell {
  if (column.role === 'measure') {
    return { text: formatNumber(cell as number | string | null | undefined, spec.viz.valueFormat), numeric: true };
  }
  if (cell === null || cell === undefined) return { text: EMPTY_VALUE, numeric: false };
  if (typeof cell === 'boolean') return { text: cell ? 'Yes' : 'No', numeric: false };
  return { text: formatCategory(cell, column, grain), numeric: column.type === 'number' };
}

export interface ViewProps {
  spec: ChartSpecInput;
  result: QueryResult;
  theme: ChartTheme;
  height: number | string;
}

export function KpiView({ spec, result, theme, height }: ViewProps): ReactNode {
  const parts = kpiParts(spec, result);
  const style: CSSProperties = {
    minHeight: height,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 4,
    padding: 16,
    fontFamily: theme.fontFamily,
    color: theme.text,
    background: theme.background,
    border: `1px solid ${theme.grid}`,
    borderRadius: theme.radius,
  };
  return (
    <div style={style} role="group" aria-label={`${spec.title ?? 'KPI'}: ${parts?.value ?? EMPTY_VALUE}`}>
      <div style={{ color: theme.muted, fontSize: 14 }}>{spec.title ?? parts?.label}</div>
      <div style={{ fontSize: 'clamp(28px, 6vw, 44px)', fontWeight: 600, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
        {parts?.value ?? EMPTY_VALUE}
      </div>
      {spec.title && parts ? <div style={{ color: theme.muted, fontSize: 12 }}>{parts.label}</div> : null}
    </div>
  );
}

export function TableView({ spec, result, theme, height }: ViewProps): ReactNode {
  const grains = spec.query.dimensions.map((d) => d.grain);
  const dimOrder = new Map(shapeOf(result).dimensions.map((d, i) => [d.index, grains[i]]));
  const th: CSSProperties = {
    position: 'sticky',
    top: 0,
    background: theme.background,
    color: theme.muted,
    fontWeight: 600,
    textAlign: 'left',
    padding: '8px 12px',
    borderBottom: `1px solid ${theme.grid}`,
    whiteSpace: 'nowrap',
  };
  return (
    // Scrollable region must be focusable so keyboard users can scroll it.
    <div
      tabIndex={0}
      role="region"
      aria-label={spec.title ?? 'Data table'}
      style={{
        maxHeight: height,
        overflow: 'auto',
        border: `1px solid ${theme.grid}`,
        borderRadius: theme.radius,
        fontFamily: theme.fontFamily,
        color: theme.text,
        fontSize: 14,
      }}
    >
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <caption style={SR_ONLY}>{spec.title ?? 'Data table'}</caption>
        <thead>
          <tr>
            {result.columns.map((c) => (
              <th key={c.key} scope="col" style={{ ...th, textAlign: c.role === 'measure' ? 'right' : 'left' }}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row, ri) => (
            <tr key={ri}>
              {result.columns.map((c, ci) => {
                const cell = tableCell(row[ci], c, spec, dimOrder.get(ci));
                return (
                  <td
                    key={c.key}
                    style={{
                      padding: '6px 12px',
                      borderBottom: `1px solid ${theme.grid}`,
                      textAlign: cell.numeric ? 'right' : 'left',
                      fontVariantNumeric: cell.numeric ? 'tabular-nums' : 'normal',
                    }}
                  >
                    {cell.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const SR_ONLY: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};
