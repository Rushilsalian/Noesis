import { describe, expect, it } from 'vitest';
import { headingId, parseMarkdown } from '../lib/markdown';
import { getAllMarketingPaths, getRelatedGuides, loadBrandRegistry } from '../lib/registry';

describe('guides', () => {
  const registry = loadBrandRegistry();
  const { guides } = registry;
  const paths = new Set(getAllMarketingPaths(registry));

  it('gives every guide its own focus keyword, title and description', () => {
    for (const pick of [
      (g: (typeof guides)[number]) => g.keyword.toLowerCase(),
      (g: (typeof guides)[number]) => g.seoTitle ?? g.title,
      (g: (typeof guides)[number]) => g.description,
    ]) {
      expect(new Set(guides.map(pick)).size).toBe(guides.length);
    }
  });

  it('links only to pages that exist', () => {
    for (const g of guides) {
      for (const [, href] of g.body.matchAll(/\]\((\/[^)#]*)[^)]*\)/g)) {
        expect(paths.has(href ?? ''), `${g.slug} -> ${href}`).toBe(true);
      }
    }
  });

  it('links every product guide to its product page', () => {
    const teaching = new Set(['sql']);
    for (const g of guides.filter((x) => !teaching.has(x.topic) && x.slug !== 'sql-server-rename-column-safely')) {
      expect(g.body, g.slug).toContain(`](/products/${g.product})`);
    }
  });

  it('has parseable bodies with unique heading ids and at least one related guide', () => {
    for (const g of guides) {
      const ids = parseMarkdown(g.body).flatMap((b) => (b.type === 'heading' ? [headingId(b.text)] : []));
      expect(ids.length, g.slug).toBeGreaterThan(1);
      expect(new Set(ids).size, g.slug).toBe(ids.length);
      expect(getRelatedGuides(g, registry).length, g.slug).toBeGreaterThan(0);
    }
  });

  it.each([
    ['old brand names', /\b(Noesis Lineage|Noesis Embed|Noesis Atlas)\b/],
    ['drafting markers', /\b(TODO|TBD|FIXME|VERIFY|lorem)\b/],
    ['prices, which live only in content/pricing.ts', /₹\s*[\d,]+\s*(\/|a |per )/],
    ['unverified social proof', /\b(trusted by|our customers|testimonial)\b/i],
  ])('contains no %s', (_name, re) => {
    for (const g of guides) expect(`${g.title} ${g.description} ${g.body}`, g.slug).not.toMatch(re);
  });
});
