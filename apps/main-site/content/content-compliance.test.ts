import { describe, expect, it } from 'vitest';
import { loadBrandRegistry } from '../lib/registry';
import * as snippets from './snippets';

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

describe('brand content compliance', () => {
  const registry = loadBrandRegistry();
  const productAndFamilyCopy = [
    ...strings(registry.families),
    ...strings(registry.products),
    ...strings(snippets),
  ];

  it('contains all 7 products and 4 families', () => {
    expect(registry.families).toHaveLength(4);
    expect(registry.products).toHaveLength(7);
  });

  it.each([
    ['old brand names', /\b(Noesis Lineage|Noesis Embed|Noesis Atlas)\b/i],
    ['placeholder markers', /\b(TODO|TBD|FIXME|lorem|ipsum|placeholder|xxx)\b/i],
    ['invented percentage metrics', /\d\s*%/],
    ['unverified social-proof claims', /\b(trusted by|our customers|testimonial|case stud|used by)\b/i],
    ['pricing hypotheses in product briefs', /₹|\$\s*\d+/],
    ['market sizing or merge-rate claims', /\b(TAM|SAM|SOM|merge rate|market size)\b/i],
  ])('product & family copy contains no %s', (_name, re) => {
    for (const s of productAndFamilyCopy) {
      expect(s).not.toMatch(re);
    }
  });
});

