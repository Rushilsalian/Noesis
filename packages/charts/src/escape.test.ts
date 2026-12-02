import { describe, expect, it } from 'vitest';
import { DEFAULT_NUMBER_FORMAT } from '@noesis/shared';
import { escapeHtml } from './data';
import { formatNumber } from './format';
import { tooltipHtml } from './options';

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });

  it('escapes header, series name and value in tooltips', () => {
    const html = tooltipHtml(
      [
        { seriesName: '<script>alert(1)</script>', axisValueLabel: '"><svg onload=x>', value: '<b>1</b>' },
        { seriesName: 'B', value: 2 },
      ],
      DEFAULT_NUMBER_FORMAT,
    );
    expect(html).not.toMatch(/<script|<svg|<img/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;&gt;&lt;svg');
  });

  it('drops non-string markers', () => {
    expect(tooltipHtml({ marker: { evil: true }, name: 'x', value: 1 }, DEFAULT_NUMBER_FORMAT)).not.toContain('object');
  });
});

describe('default number format', () => {
  it('local default matches @noesis/shared and renders INR with lakh grouping', () => {
    expect(formatNumber(1234567)).toBe(formatNumber(1234567, DEFAULT_NUMBER_FORMAT));
    expect(formatNumber(1234567)).toBe('₹12,34,567.00');
  });
});
