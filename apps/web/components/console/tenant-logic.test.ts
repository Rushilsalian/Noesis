import { describe, expect, it } from 'vitest';
import { parseStoredTenant, reconcileTenant, serializeTenant, TENANT_LIST_CAP } from './tenant-logic';

describe('stored tenant', () => {
  it('round-trips string and number values', () => {
    expect(parseStoredTenant(serializeTenant({ mode: 'value', value: 'acme' }))).toEqual({ mode: 'value', value: 'acme' });
    expect(parseStoredTenant(serializeTenant({ mode: 'value', value: 7 }))).toEqual({ mode: 'value', value: 7 });
  });
  it('never remembers all-tenants', () => {
    expect(serializeTenant({ mode: 'all' })).toBeNull();
    expect(serializeTenant(null)).toBeNull();
    expect(parseStoredTenant(JSON.stringify({ mode: 'all' }))).toBeNull();
  });
  it('ignores malformed input', () => {
    for (const raw of [null, '', 'nope', '[]', '{"mode":"value"}', '{"mode":"value","value":""}', '{"mode":"value","value":{}}']) {
      expect(parseStoredTenant(raw)).toBeNull();
    }
  });
});

describe('reconcileTenant', () => {
  const opts = ['a', 'b'];
  it('picks the first tenant when none is chosen', () => {
    expect(reconcileTenant(null, opts, false)).toEqual({ mode: 'value', value: 'a' });
  });
  it('keeps a valid remembered tenant', () => {
    expect(reconcileTenant({ mode: 'value', value: 'b' }, opts, false)).toBeUndefined();
  });
  it('replaces a remembered tenant missing from a complete list', () => {
    expect(reconcileTenant({ mode: 'value', value: 'gone' }, opts, false)).toEqual({ mode: 'value', value: 'a' });
  });
  it('treats 1 and "1" as different tenants', () => {
    expect(reconcileTenant({ mode: 'value', value: 1 }, ['1'], false)).toEqual({ mode: 'value', value: '1' });
  });
  it('trusts a remembered tenant when the list hit the cap', () => {
    const big = Array.from({ length: TENANT_LIST_CAP }, (_, i) => `t${i}`);
    expect(reconcileTenant({ mode: 'value', value: 'zzz' }, big, false)).toBeUndefined();
  });
  it('keeps all-tenants and does nothing without options or in manual mode', () => {
    expect(reconcileTenant({ mode: 'all' }, opts, false)).toBeUndefined();
    expect(reconcileTenant(null, [], false)).toBeUndefined();
    expect(reconcileTenant(null, opts, true)).toBeUndefined();
  });
});
