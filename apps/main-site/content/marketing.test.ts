import { describe, expect, it } from 'vitest';
import * as copy from './marketing';
import * as snippets from './snippets';

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

const all = [...strings(copy), ...strings(snippets)];

describe('marketing content', () => {
  it('has content', () => {
    expect(all.length).toBeGreaterThan(20);
    expect(copy.products).toHaveLength(4);
    expect(copy.principles).toHaveLength(6);
    expect(copy.notList).toHaveLength(3);
  });

  it.each([
    ['placeholder markers', /\b(TODO|TBD|FIXME|lorem|ipsum|placeholder|xxx)\b/i],
    ['percentage metrics', /\d\s*%/],
    ['numeric multipliers', /\b\d+\s*x\b/i],
    ['customer or social-proof claims', /\b(trusted by|our customers|testimonial|case stud|used by)\b/i],
    ['unconfirmed install commands', /\b(pip|npm|pnpm|yarn) install\b/i],
  ])('contains no %s', (_name, re) => {
    for (const s of all) expect(s).not.toMatch(re);
  });

  it('publishes INR plans synced with launch billing', () => {
    expect(copy.plans.map((p) => p.priceLabel)).toEqual([
      '₹0 / month',
      '₹2,999 / month',
      '₹9,999 / month',
      '₹4,999 / month',
      '₹12,999 / month',
    ]);
  });

  it('uses "coming soon" only through the Atlas status', () => {
    for (const s of all) expect(s).not.toMatch(/coming soon/i);
    const soon = copy.products.filter((p) => p.status === 'coming-soon');
    expect(soon.map((p) => p.slug)).toEqual(['atlas']);
  });

  it('marks GitQL as early access and never claims a public release or repository', () => {
    const gitql = copy.products.find((p) => p.slug === 'gitql');
    expect(gitql?.status).toBe('early-access');
    for (const s of strings(copy.gitqlPage)) {
      expect(s).not.toMatch(/github\.com|open source|download|brew install|go install/i);
    }
  });
});
