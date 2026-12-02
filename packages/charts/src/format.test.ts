import { describe, expect, it } from 'vitest';
import { DEFAULT_NUMBER_FORMAT, type NumberFormat } from '@noesis/shared';
import { formatAxisValue, formatNumber } from './format';

const inr = (over: Partial<NumberFormat> = {}): NumberFormat => ({ ...DEFAULT_NUMBER_FORMAT, ...over });

describe('formatNumber: Indian grouping', () => {
  it('uses the default INR / indian format', () => {
    expect(formatNumber(12345678)).toBe('₹1,23,45,678.00');
  });

  it.each([
    [0, '₹0.00'],
    [999, '₹999.00'],
    [1000, '₹1,000.00'],
    [99999, '₹99,999.00'],
    [100000, '₹1,00,000.00'],
    [9999999, '₹99,99,999.00'],
    [10000000, '₹1,00,00,000.00'],
    [1234567890, '₹1,23,45,67,890.00'],
  ])('groups %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });

  it('formats negatives with a leading minus', () => {
    expect(formatNumber(-12345678)).toBe('-₹1,23,45,678.00');
  });

  it('does not print negative zero', () => {
    expect(formatNumber(-0.001)).toBe('₹0.00');
    expect(formatNumber(-0)).toBe('₹0.00');
  });

  it('honours decimals 0 to 4', () => {
    expect(formatNumber(1234.5678, inr({ decimals: 0 }))).toBe('₹1,235');
    expect(formatNumber(1234.5678, inr({ decimals: 4 }))).toBe('₹1,234.5678');
    expect(formatNumber(1.005, inr({ decimals: 2 }))).toBe('₹1.01');
  });

  it('formats plain numbers without a symbol', () => {
    expect(formatNumber(1234567, { style: 'number', notation: 'indian', compact: false, decimals: 0 })).toBe(
      '12,34,567',
    );
  });

  it('accepts numeric strings (bigint/decimal results)', () => {
    expect(formatNumber('1234567.5', inr({ decimals: 1 }))).toBe('₹12,34,567.5');
  });

  it.each([null, undefined, '', 'abc', Number.NaN, Number.POSITIVE_INFINITY])('returns an em dash for %s', (v) => {
    expect(formatNumber(v as number | null)).toBe('—');
  });
});

describe('formatNumber: other currencies and international notation', () => {
  it('groups internationally', () => {
    expect(formatNumber(12345678, inr({ notation: 'international' }))).toBe('₹12,345,678.00');
  });
  it('supports USD and EUR symbols', () => {
    expect(formatNumber(1234.5, inr({ currency: 'USD', notation: 'international' }))).toBe('$1,234.50');
    expect(formatNumber(1234.5, inr({ currency: 'EUR', notation: 'international' }))).toBe('€1,234.50');
  });
});

describe('formatNumber: compact (K / L / Cr)', () => {
  const c = (over: Partial<NumberFormat> = {}): NumberFormat => inr({ compact: true, ...over });

  it.each([
    [999, '₹999.00'],
    [1000, '₹1.00K'],
    [12500, '₹12.50K'],
    [99000, '₹99.00K'],
    [100000, '₹1.00L'],
    [150000, '₹1.50L'],
    [9900000, '₹99.00L'],
    [10000000, '₹1.00Cr'],
    [123456789, '₹12.35Cr'],
  ])('compacts %s', (value, expected) => {
    expect(formatNumber(value, c())).toBe(expected);
  });

  it('promotes at rounding boundaries instead of printing 100.00K', () => {
    expect(formatNumber(99999.9, c())).toBe('₹1.00L');
    expect(formatNumber(99999999, c())).toBe('₹10.00Cr');
  });

  it('keeps Indian grouping for very large crore values', () => {
    expect(formatNumber(1.23456e12, c({ decimals: 0 }))).toBe('₹1,23,456Cr');
  });

  it('handles negatives', () => {
    expect(formatNumber(-250000, c())).toBe('-₹2.50L');
    expect(formatNumber(-12500000, c({ decimals: 1 }))).toBe('-₹1.3Cr');
  });

  it('respects decimals', () => {
    expect(formatNumber(1234567, c({ decimals: 0 }))).toBe('₹12L');
    expect(formatNumber(1234567, c({ decimals: 3 }))).toBe('₹12.346L');
  });

  it('compacts internationally to K / M / B / T', () => {
    const f = c({ notation: 'international' });
    expect(formatNumber(1500, f)).toBe('₹1.50K');
    expect(formatNumber(2500000, f)).toBe('₹2.50M');
    expect(formatNumber(3e9, f)).toBe('₹3.00B');
    expect(formatNumber(4e12, f)).toBe('₹4.00T');
  });

  it('compacts plain numbers without a symbol', () => {
    expect(formatNumber(2500000, { style: 'number', notation: 'indian', compact: true, decimals: 1 })).toBe('25.0L');
  });
});

describe('formatNumber: percent', () => {
  const p = (over: Partial<NumberFormat> = {}): NumberFormat => ({
    style: 'percent',
    notation: 'indian',
    compact: false,
    decimals: 2,
    ...over,
  });

  it('treats the value as a ratio', () => {
    expect(formatNumber(0.256, p())).toBe('25.60%');
    expect(formatNumber(1, p({ decimals: 0 }))).toBe('100%');
  });
  it('handles negatives and Indian grouping', () => {
    expect(formatNumber(-0.05, p())).toBe('-5.00%');
    expect(formatNumber(1234.5, p({ decimals: 0 }))).toBe('1,23,450%');
  });
  it('ignores compact', () => {
    expect(formatNumber(50, p({ compact: true, decimals: 0 }))).toBe('5,000%');
  });
});

describe('formatAxisValue', () => {
  it('is compact with trimmed zeros', () => {
    expect(formatAxisValue(150000, DEFAULT_NUMBER_FORMAT)).toBe('₹1.5L');
    expect(formatAxisValue(20000000, DEFAULT_NUMBER_FORMAT)).toBe('₹2Cr');
    expect(formatAxisValue(0, DEFAULT_NUMBER_FORMAT)).toBe('₹0');
    expect(formatAxisValue(-5000, DEFAULT_NUMBER_FORMAT)).toBe('-₹5K');
  });
  it('keeps percent as percent', () => {
    expect(formatAxisValue(0.25, { style: 'percent', notation: 'indian', compact: false, decimals: 2 })).toBe('25%');
  });
});
