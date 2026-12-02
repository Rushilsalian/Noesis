import type { Dataset, QuerySpec } from '@noesis/shared';

export const WS = '11111111-1111-4111-8111-111111111111';
export const DS_ID = '22222222-2222-4222-8222-222222222222';
export const SRC_ID = '33333333-3333-4333-8333-333333333333';

export const dataset: Dataset = {
  id: DS_ID,
  workspaceId: WS,
  datasourceId: SRC_ID,
  name: 'Orders',
  source: { schema: 'public', table: 'noesis_demo_orders' },
  dimensions: [
    { name: 'region', label: 'Region', column: 'region', type: 'string' },
    { name: 'order_date', label: 'Order date', column: 'order_date', type: 'date' },
    { name: 'qty', label: 'Quantity', column: 'quantity', type: 'number' },
    { name: 'paid', label: 'Paid', column: 'is_paid', type: 'boolean' },
  ],
  measures: [
    { name: 'orders', label: 'Orders', agg: 'count', column: null, format: fmt() },
    { name: 'customers', label: 'Customers', agg: 'count_distinct', column: 'customer_id', format: fmt() },
    { name: 'revenue', label: 'Revenue', agg: 'sum', column: 'amount_inr', format: fmt() },
    { name: 'avg_amount', label: 'Avg', agg: 'avg', column: 'amount_inr', format: fmt() },
    { name: 'min_amount', label: 'Min', agg: 'min', column: 'amount_inr', format: fmt() },
    { name: 'max_amount', label: 'Max', agg: 'max', column: 'amount_inr', format: fmt() },
  ],
  tenantColumn: 'tenant_id',
  tenantColumnType: 'string',
  embeddable: true,
  cacheTtlSeconds: 600,
  version: 3,
};

function fmt(): Dataset['measures'][number]['format'] {
  return { style: 'currency', currency: 'INR', notation: 'indian', compact: false, decimals: 2 };
}

export function spec(over: Partial<QuerySpec>): QuerySpec {
  return {
    datasetId: DS_ID,
    dimensions: [],
    measures: [],
    filters: [],
    sort: [],
    limit: 500,
    ...over,
  };
}
