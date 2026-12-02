import { describe, expect, it } from 'vitest';
import {
  buildCreateDatasetRequest,
  buildUpdateDatasetRequest,
  dimensionTypeFor,
  draftFromTable,
  fieldNameFor,
  tenantTypeFor,
} from './dataset-logic';

const WS = '11111111-1111-4111-8111-111111111111';
const DS = '22222222-2222-4222-8222-222222222222';

const orders = {
  schema: 'public',
  name: 'noesis_demo_orders',
  kind: 'table' as const,
  columns: [
    { name: 'tenant_id', dataType: 'text', nullable: false },
    { name: 'order_id', dataType: 'bigint', nullable: false },
    { name: 'order_date', dataType: 'date', nullable: false },
    { name: 'category', dataType: 'text', nullable: true },
    { name: 'quantity', dataType: 'integer', nullable: true },
    { name: 'amount_inr', dataType: 'numeric', nullable: true },
    { name: 'weird col', dataType: 'text', nullable: true },
  ],
};

describe('type guessing', () => {
  it('maps db types', () => {
    expect(dimensionTypeFor('timestamp with time zone')).toBe('datetime');
    expect(dimensionTypeFor('date')).toBe('date');
    expect(dimensionTypeFor('numeric(14,2)')).toBe('number');
    expect(dimensionTypeFor('boolean')).toBe('boolean');
    expect(dimensionTypeFor('character varying')).toBe('string');
    expect(tenantTypeFor('uuid')).toBe('uuid');
    expect(tenantTypeFor('integer')).toBe('integer');
    expect(tenantTypeFor('text')).toBe('string');
  });
  it('derives valid field names', () => {
    expect(fieldNameFor('OrderDate')).toBe('order_date');
    expect(fieldNameFor('1st')).toBe('f_1st');
    expect(fieldNameFor('---')).toBe('');
  });
});

describe('draftFromTable', () => {
  const draft = draftFromTable(orders);
  it('guesses roles, tenant and skips unusable columns', () => {
    const role = (c: string) => draft.columns.find((x) => x.column === c);
    expect(role('amount_inr')).toMatchObject({ role: 'measure', formatStyle: 'currency' });
    expect(role('quantity')?.role).toBe('measure');
    expect(role('order_id')?.role).toBe('dimension');
    expect(role('order_date')).toMatchObject({ role: 'dimension', dimType: 'date' });
    expect(role('weird col')).toMatchObject({ role: 'none', usable: false });
    expect(draft.tenantColumn).toBe('tenant_id');
    expect(draft.tenantColumnType).toBe('string');
  });
  it('builds a valid create request', () => {
    const r = buildCreateDatasetRequest(WS, DS, orders, { ...draft, embeddable: true });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.source).toEqual({ schema: 'public', table: 'noesis_demo_orders' });
      expect(r.value.measures.map((m) => m.name)).toContain('row_count');
      expect(r.value.tenantColumn).toBe('tenant_id');
      expect(r.value.embeddable).toBe(true);
    }
  });
  it('rejects embeddable without a tenant column', () => {
    const r = buildCreateDatasetRequest(WS, DS, orders, {
      ...draft,
      tenantColumn: '',
      tenantColumnType: '',
      embeddable: true,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.some((i) => i.path === 'embeddable')).toBe(true);
  });
  it('update request carries the version', () => {
    const r = buildUpdateDatasetRequest(3, draft);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.version).toBe(3);
  });
});
