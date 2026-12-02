'use client';

import type { ReactNode } from 'react';
import { NoesisChart, type NoesisChartProps } from './NoesisChart';

type TypedProps = NoesisChartProps;

function typed(props: TypedProps, type: NoesisChartProps['spec']['type']): ReactNode {
  return <NoesisChart {...props} spec={{ ...props.spec, type }} />;
}

export function BarChart(props: TypedProps): ReactNode {
  return typed(props, 'bar');
}
export function LineChart(props: TypedProps): ReactNode {
  return typed(props, 'line');
}
export function AreaChart(props: TypedProps): ReactNode {
  return typed(props, 'area');
}
export function ComboChart(props: TypedProps): ReactNode {
  return typed(props, 'combo');
}
export function KpiTile(props: TypedProps): ReactNode {
  return typed(props, 'kpi');
}
export function DataTable(props: TypedProps): ReactNode {
  return typed(props, 'table');
}
/** Pie by default; `donut` switches to a ring. */
export function PieChart(props: TypedProps & { donut?: boolean }): ReactNode {
  const { donut = false, ...rest } = props;
  return typed(rest, donut ? 'donut' : 'pie');
}
