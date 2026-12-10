import { describe, expect, it } from 'vitest';
import {
  FamilyFrontmatterSchema,
  ProductFrontmatterSchema,
  WaitlistRequestSchema,
  isLabProduct,
  isWaitlistStatus,
  validateBrandRegistry,
  type ProductFrontmatter,
} from './brand';

const validFamily = {
  slug: 'data',
  name: 'Data',
  promise: 'Understand your data and share it clearly.',
  order: 1,
};

const validProduct: ProductFrontmatter = {
  slug: 'lineage',
  name: 'Lineage',
  family: 'data',
  status: 'live',
  oneLiner: 'See how your SQL Server tables and stored procedures connect.',
  headline: 'Map your legacy database in one command.',
  problem: 'Years of business logic live in stored procedures.',
  steps: [
    { title: 'Scan', body: 'Run one command.' },
    { title: 'Inspect', body: 'Open the map.' },
    { title: 'Share', body: 'Share optionally.' },
  ],
  features: [{ title: 'Local scan', body: 'Nothing leaves your machine.' }],
  audience: 'Developers and data engineers.',
  trustPoints: ['Read-only catalog scan'],
  cta: { label: 'Open viewer', href: 'https://app.usenoesis.dev/lineage' },
  related: [],
  order: 1,
  accentFrom: 'data',
};

describe('brand schemas & registry validation', () => {
  it('validates valid family and product frontmatter', () => {
    expect(FamilyFrontmatterSchema.safeParse(validFamily).success).toBe(true);
    expect(ProductFrontmatterSchema.safeParse(validProduct).success).toBe(true);
  });

  it('rejects invalid product status and step counts != 3', () => {
    expect(
      ProductFrontmatterSchema.safeParse({ ...validProduct, status: 'coming-soon' }).success,
    ).toBe(false);
    expect(
      ProductFrontmatterSchema.safeParse({ ...validProduct, steps: [validProduct.steps[0]] }).success,
    ).toBe(false);
  });

  it('fails when product references unknown family', () => {
    expect(() =>
      validateBrandRegistry([validFamily], [{ ...validProduct, family: 'unknown', accentFrom: 'unknown' }]),
    ).toThrow(/unknown family/i);
  });

  it('fails when accentFrom does not match family', () => {
    expect(() =>
      validateBrandRegistry([validFamily], [{ ...validProduct, accentFrom: 'geo' }]),
    ).toThrow(/accentFrom/i);
  });

  it('fails when related references unknown product', () => {
    expect(() =>
      validateBrandRegistry([validFamily], [{ ...validProduct, related: ['missing'] }]),
    ).toThrow(/unknown related product/i);
  });

  it('requires a lab stage for research products and allows it only for them', () => {
    const lab = { stage: 'Design', summary: 'Spec and build plan written.' };
    expect(() =>
      validateBrandRegistry([validFamily], [{ ...validProduct, status: 'research' }]),
    ).toThrow(/lab stage/i);
    expect(() => validateBrandRegistry([validFamily], [{ ...validProduct, lab }])).toThrow(/lab stage/i);
    const ok = validateBrandRegistry([validFamily], [{ ...validProduct, status: 'research', lab }]);
    expect(ok.products[0]?.lab?.stage).toBe('Design');
    expect(isLabProduct({ status: 'research' })).toBe(true);
    expect(isLabProduct({ status: 'beta' })).toBe(false);
  });

  it('sorts families and products by order', () => {
    const f1 = { ...validFamily, slug: 'geo', name: 'Geo', order: 2 };
    const f2 = { ...validFamily, slug: 'data', name: 'Data', order: 1 };
    const p1 = { ...validProduct, slug: 'embed', name: 'Embed', order: 2 };
    const p2 = { ...validProduct, slug: 'lineage', name: 'Lineage', order: 1 };
    const res = validateBrandRegistry([f1, f2], [p1, p2]);
    expect(res.families.map((f) => f.slug)).toEqual(['data', 'geo']);
    expect(res.products.map((p) => p.slug)).toEqual(['lineage', 'embed']);
  });

  it('validates waitlist requests and status eligibility', () => {
    expect(isWaitlistStatus('early-access')).toBe(true);
    expect(isWaitlistStatus('exploring')).toBe(true);
    expect(isWaitlistStatus('beta')).toBe(true);
    expect(isWaitlistStatus('research')).toBe(true);
    expect(isWaitlistStatus('live')).toBe(false);

    const ok = WaitlistRequestSchema.safeParse({
      productSlug: 'terra',
      email: 'USER@Example.COM ',
      consent: true,
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.email).toBe('user@example.com');

    expect(
      WaitlistRequestSchema.safeParse({
        productSlug: 'terra',
        email: 'user@example.com',
        consent: false,
      }).success,
    ).toBe(false);
  });
});
